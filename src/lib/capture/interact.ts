import type { ElementHandle, Page } from "playwright";
import { canBeSeen } from "./controls";
import type { Control } from "./inventory";
import { findRestless, looksDifferent } from "./pixels";

export interface FocusProbe {
  control: Control;
  /** Whether anything near the control looks different while it has keyboard focus. */
  indicated: boolean;
}

export interface ClickProbe {
  control: Control;
  /** Whether anything changes when the mouse moves over it. */
  hover: boolean;
  /**
   * What a click did. "visible" changed the screen. "other" did something a screenshot cannot
   * judge, such as asking the server for data. "none" did nothing noticeable.
   */
  response: "visible" | "other" | "none";
  /** How long the screen is known to have stayed the same after the click. */
  unchangedMs: number;
}

export interface Interactions {
  focused: FocusProbe[];
  clicked: ClickProbe[];
  /** Controls that could have been clicked, including those left out for lack of time. */
  clickable: number;
}

export const MAX_FOCUSED = 25;
export const MAX_CLICKED = 15;
const TIME_LIMIT_MS = 35_000;
/** After a second without a response, people assume that nothing happened. */
const RESPONSE_LIMIT_MS = 1000;
const FOCUS_MARGIN = 40;

const TEXT_ROLES = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);
const CLICK_ROLES = new Set(["button", "checkbox", "menuitem", "radio", "switch", "tab"]);

/**
 * Labels that suggest an action with consequences. The network is cut before anything is clicked, so
 * this is only a second line of defence, and it knows only English.
 */
const RISKY =
  /\b(delete|remove|erase|pay|buy|purchase|order|checkout|donate|subscribe|unsubscribe|send|submit|publish|post|sign out|log ?out|transfer|confirm|accept)\b/i;

const screenshot = (page: Page) => page.screenshot({ animations: "disabled", timeout: 5000 });

/**
 * Tries the page's controls and records what visibly responds. The page must already be offline, so
 * that nothing done here can reach the site.
 */
export async function interact(page: Page, controls: readonly Control[]): Promise<Interactions> {
  const deadline = Date.now() + TIME_LIMIT_MS;
  // Smooth scrolling would look like a response.
  await page.evaluate(() =>
    document.documentElement.style.setProperty("scroll-behavior", "auto", "important"),
  );
  // Focus comes first, because clicking can change what is on the page.
  const focused = await probeFocus(page, controls, deadline - TIME_LIMIT_MS / 2);
  return { focused, ...(await probeClicks(page, controls, deadline)) };
}

async function probeFocus(
  page: Page,
  controls: readonly Control[],
  deadline: number,
): Promise<FocusProbe[]> {
  const selectors = controls.map(({ selector }) => selector);
  const probes = new Map<Control, FocusProbe>();
  await page.mouse.move(0, 0);

  for (let stop = 0; stop < MAX_FOCUSED * 2 && probes.size < MAX_FOCUSED; stop++) {
    if (Date.now() > deadline) break;
    // Only a real key press shows the styles that sites reserve for keyboard users.
    await page.keyboard.press("Tab");
    const active = await page.evaluate((all) => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      const { x, y, width, height } = element.getBoundingClientRect();
      return {
        index: all.findIndex((selector) => document.querySelector(selector) === element),
        box: { x, y, width, height },
      };
    }, selectors);
    if (!active) break; // past the last control

    const control = controls[active.index];
    if (!control) continue;
    if (probes.has(control)) break; // back at the start
    // In a text field the blinking cursor already shows where the focus is.
    if (!canBeSeen(control) || TEXT_ROLES.has(control.role ?? "")) continue;

    const withFocus = await screenshot(page);
    // Tab still continues from here after the focus is removed.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const without = await screenshot(page);
    const { x, y, width, height } = active.box;
    probes.set(control, {
      control,
      indicated: looksDifferent(without, withFocus, {
        within: {
          x: x - FOCUS_MARGIN,
          y: y - FOCUS_MARGIN,
          width: width + FOCUS_MARGIN * 2,
          height: height + FOCUS_MARGIN * 2,
        },
      }),
    });
  }
  return [...probes.values()];
}

/** Whether a click on this control should do something, and is acceptable to try. */
function worthClicking(control: Control): boolean {
  const { appearance, detectedBy, label, role, styles, tag } = control;
  if (!canBeSeen(control) || RISKY.test(`${label} ${appearance.text}`)) return false;
  // Many click handlers only collect statistics. A pointer cursor suggests there is more to it.
  if (detectedBy === "listener") return styles.cursor === "pointer";
  return tag === "button" || tag === "summary" || CLICK_ROLES.has(role ?? "");
}

async function findClickable(page: Page, controls: readonly Control[]) {
  const found: { control: Control; handle: ElementHandle<Element> }[] = [];
  const seen = new Set<string>();
  for (const control of controls.filter(worthClicking)) {
    // One of several identical buttons is enough.
    const kind = `${control.tag} ${control.label || control.appearance.text}`;
    if (seen.has(kind)) continue;
    // Handles keep pointing to the same element when clicks rearrange the page.
    const handle = await page.$(control.selector);
    const expected = await handle?.evaluate((element) => {
      if (element.closest("a[href]:not([href^='#'])")) return false; // leaves the page
      if (
        (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) &&
        ["submit", "image", "reset"].includes(element.type) &&
        element.form
      ) {
        return false;
      }
      // Choosing what is already chosen does nothing, rightly.
      const chosen = element instanceof HTMLInputElement && element.type === "radio" && element.checked;
      return !chosen && !element.matches("[aria-selected=true], [role=radio][aria-checked=true], [aria-current]:not([aria-current=false])");
    });
    if (handle && expected) {
      seen.add(kind);
      found.push({ control, handle });
    }
  }
  return found;
}

async function probeClicks(page: Page, controls: readonly Control[], deadline: number) {
  const candidates = await findClickable(page, controls);
  const clicked: ClickProbe[] = [];
  for (const { control, handle } of candidates) {
    if (clicked.length >= MAX_CLICKED || Date.now() > deadline || page.isClosed()) break;
    try {
      const probe = await probeClick(page, handle);
      if (probe) clicked.push({ control, ...probe });
    } catch (error) {
      // An earlier click may have removed or hidden this control, so it cannot be judged.
      if (page.isClosed()) throw error;
    }
  }
  return { clicked, clickable: candidates.length };
}

/** Middle of the element, if a click there would reach it. */
async function reach(page: Page, handle: ElementHandle<Element>) {
  await handle.scrollIntoViewIfNeeded({ timeout: 1000 });
  return handle.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    const top = document.elementFromPoint(point.x, point.y);
    return top && (element.contains(top) || top.contains(element)) ? point : null;
  });
}

async function probeClick(
  page: Page,
  handle: ElementHandle<Element>,
): Promise<Omit<ClickProbe, "control"> | null> {
  await page.mouse.move(0, 0);
  let point = await reach(page, handle);
  if (!point) {
    // A menu or dialog from the previous click may be in the way.
    await page.keyboard.press("Escape");
    point = await reach(page, handle);
    if (!point) return null;
  }

  // Otherwise the last control losing its focus ring would look like a response to this click.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  const idle = await screenshot(page);
  await page.waitForTimeout(150);
  const rested = await screenshot(page);
  const restless = findRestless(idle, rested);

  await page.mouse.move(point.x, point.y);
  const hovered = await screenshot(page);
  const hover = looksDifferent(rested, hovered, { restless });

  const signs = watchForOtherResponses(page);
  try {
    await page.mouse.down();
    const pressed = await screenshot(page);
    await page.mouse.up();
    const start = performance.now();
    if (looksDifferent(hovered, pressed, { restless })) {
      return { hover, response: "visible", unchangedMs: 0 };
    }

    let unchangedMs = 0;
    for (;;) {
      const taken = performance.now() - start;
      if (looksDifferent(hovered, await screenshot(page), { restless })) {
        return { hover, response: "visible", unchangedMs };
      }
      unchangedMs = Math.round(taken);
      if (taken >= RESPONSE_LIMIT_MS) break;
      await page.waitForTimeout(50);
    }
    const movedFocus = await handle.evaluate(
      (element) =>
        document.activeElement !== document.body &&
        document.activeElement !== null &&
        !element.contains(document.activeElement) &&
        !document.activeElement.contains(element),
    );
    return { hover, response: signs.seen() || movedFocus ? "other" : "none", unchangedMs };
  } finally {
    signs.stop();
  }
}

/** Notices effects of a click that do not show in a screenshot of the page. */
function watchForOtherResponses(page: Page) {
  const url = page.url();
  let seen = false;
  const notice = () => {
    seen = true;
  };
  const onRequest = (request: { resourceType(): string }) => {
    if (request.resourceType() !== "ping") notice(); // pings only collect statistics
  };
  const onDialog = (dialog: { dismiss(): Promise<void> }) => {
    notice();
    void dialog.dismiss().catch(() => {});
  };
  const onPopup = (popup: Page) => {
    notice();
    void popup.close().catch(() => {});
  };
  // Includes requests from new windows, which may never open now that the page is offline.
  page.context().on("request", onRequest);
  page.on("dialog", onDialog);
  page.on("popup", onPopup);
  page.on("filechooser", notice);
  page.on("download", notice);
  return {
    seen: () => seen || page.url() !== url,
    stop() {
      page.context().off("request", onRequest);
      page.off("dialog", onDialog);
      page.off("popup", onPopup);
      page.off("filechooser", notice);
      page.off("download", notice);
    },
  };
}
