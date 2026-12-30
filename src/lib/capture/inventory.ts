import type { Page } from "playwright";
import type { BoundingBox } from "../finding";
import { describeAppearance, type Appearance } from "./appearance";
import { describeFields, type Field } from "./fields";

export interface ControlStyles {
  color: string;
  backgroundColor: string;
  cursor: string;
  fontWeight: string;
  textDecorationLine: string;
  boxShadow: string;
  hasBorder: boolean;
}

export interface Control {
  /** CSS selector that matches only this element. */
  selector: string;
  tag: string;
  /** Role in the browser's accessibility tree, or null if assistive technology ignores it. */
  role: string | null;
  /** Accessible name, as a screen reader would announce it. Empty if there is none. */
  label: string;
  /**
   * How it was recognised: "semantic" by its element or role, "listener" only by a click handler.
   */
  detectedBy: "semantic" | "listener";
  visible: boolean;
  /** Text of a control that is not visible, such as one in a closed menu. Otherwise empty. */
  hiddenText: string;
  disabled: boolean;
  /** Relative to the top left of the page. All zeros if the element has no layout box. */
  box: BoundingBox;
  styles: ControlStyles;
  appearance: Appearance;
  /** Null if the control is not a form field. */
  field: Field | null;
}

export interface Inventory {
  controls: Control[];
  /** True if the page had more than MAX_CONTROLS controls and the rest were left out. */
  controlsTruncated: boolean;
}

export const MAX_CONTROLS = 1000;

/** Elements that are interactive by their tag or role. */
const SEMANTIC = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "summary",
  "[contenteditable]:not([contenteditable=false])",
  ...[
    "button",
    "checkbox",
    "combobox",
    "link",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "searchbox",
    "slider",
    "spinbutton",
    "switch",
    "tab",
    "textbox",
    "treeitem",
  ].map((role) => `[role=${role}]`),
].join(",");

type Described = Omit<Control, "role" | "label" | "appearance" | "field">;

// The next functions run inside the page, so they cannot use anything defined outside them.

/** Installed before the page's own scripts, because the DOM cannot list listeners afterwards. */
export function recordClickListeners() {
  const clickable = new WeakSet<EventTarget>();
  Object.defineProperty(window, "__normanDoorClickable", { value: clickable });
  const original = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (
    this: EventTarget | undefined,
    ...args: Parameters<typeof original>
  ) {
    if (this && ["click", "mousedown", "mouseup", "pointerdown", "pointerup"].includes(args[0])) {
      clickable.add(this);
    }
    return original.apply(this ?? window, args);
  };
}

function findControls(semantic: string, limit: number): Element[] {
  const listened = (window as unknown as { __normanDoorClickable?: WeakSet<EventTarget> })
    .__normanDoorClickable;

  return Array.from(document.querySelectorAll("body *"))
    .filter((element) => {
      if (element.matches(semantic)) return true;
      // React sets onclick on elements whose real handler is on the root, so this finds those too.
      const handles =
        listened?.has(element) || typeof (element as HTMLElement).onclick === "function";
      // A handler on a container of controls, or inside one, usually serves that control.
      return handles && !element.querySelector(semantic) && !element.closest(semantic);
    })
    .slice(0, limit);
}

function describeControls(elements: Element[], semantic: string): Described[] {
  const selectorFor = (element: Element): string => {
    const steps: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      const byId = node.id && `#${CSS.escape(node.id)}`;
      if (byId && document.querySelectorAll(byId).length === 1) {
        steps.unshift(byId);
        break;
      }
      const tag = CSS.escape(node.localName);
      const parent: Element | null = node.parentElement;
      const position = parent ? Array.from(parent.children).indexOf(node) + 1 : 0;
      steps.unshift(position ? `${tag}:nth-child(${position})` : tag);
    }
    return steps.join(" > ");
  };

  return elements.map((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const visible =
      rect.width > 0 &&
      rect.height > 0 &&
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const text = element.getAttribute("aria-label") ?? element.textContent ?? "";
    return {
      selector: selectorFor(element),
      tag: element.localName,
      detectedBy: element.matches(semantic) ? "semantic" : "listener",
      visible,
      hiddenText: visible ? "" : text.replace(/\s+/g, " ").trim().slice(0, 200),
      disabled: element.matches(":disabled, [aria-disabled=true]"),
      box:
        rect.width > 0 || rect.height > 0
          ? {
              x: rect.x + window.scrollX,
              y: rect.y + window.scrollY,
              width: rect.width,
              height: rect.height,
            }
          : { x: 0, y: 0, width: 0, height: 0 },
      styles: {
        color: style.color,
        backgroundColor: style.backgroundColor,
        cursor: style.cursor,
        fontWeight: style.fontWeight,
        textDecorationLine: style.textDecorationLine,
        boxShadow: style.boxShadow,
        hasBorder: ["top", "right", "bottom", "left"].some(
          (side) => parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0,
        ),
      },
    };
  });
}

/**
 * Lists the page's interactive elements in document order. Controls inside iframes and shadow roots
 * are not included.
 */
export async function takeInventory(page: Page): Promise<Inventory> {
  // The DevTools protocol gives Chromium's own accessible roles and names, which are too intricate
  // to compute reliably from the DOM.
  const cdp = await page.context().newCDPSession(page);
  try {
    const found = await cdp.send("Runtime.evaluate", {
      expression: `(${findControls})(${JSON.stringify(SEMANTIC)}, ${MAX_CONTROLS + 1})`,
    });
    const listId = found.result.objectId;
    if (found.exceptionDetails || !listId) throw new Error("Could not list the page's controls");

    const callOnList = async (functionDeclaration: string): Promise<unknown> => {
      const { result, exceptionDetails } = await cdp.send("Runtime.callFunctionOn", {
        objectId: listId,
        functionDeclaration,
        returnByValue: true,
      });
      if (exceptionDetails) {
        throw new Error("Could not describe the page's controls", {
          cause: exceptionDetails.exception?.description,
        });
      }
      return result.value;
    };
    const descriptions = (await callOnList(
      `function () { return (${describeControls})(this, ${JSON.stringify(SEMANTIC)}); }`,
    )) as Described[];
    const appearances = (await callOnList(
      `function () { return (${describeAppearance})(this); }`,
    )) as Appearance[];
    const fields = (await callOnList(
      `function () { return (${describeFields})(this); }`,
    )) as (Field | null)[];

    const { result: properties } = await cdp.send("Runtime.getProperties", {
      objectId: listId,
      ownProperties: true,
    });
    const objectIds = new Map(properties.map(({ name, value }) => [name, value?.objectId]));

    const controls = await Promise.all(
      descriptions.slice(0, MAX_CONTROLS).map(async (description, index): Promise<Control> => {
        const { nodes } = await cdp.send("Accessibility.getPartialAXTree", {
          objectId: objectIds.get(String(index)),
          fetchRelatives: false,
        });
        const node = nodes[0];
        const role = node && !node.ignored ? String(node.role?.value ?? "") : "";
        return {
          ...description,
          role: role || null,
          label: String(node?.name?.value ?? ""),
          appearance: appearances[index]!,
          field: fields[index]!,
        };
      }),
    );
    return { controls, controlsTruncated: descriptions.length > MAX_CONTROLS };
  } finally {
    await cdp.detach().catch(() => {});
  }
}
