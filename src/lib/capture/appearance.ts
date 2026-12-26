/** Red, green and blue from 0 to 255. */
export type Rgb = [number, number, number];

/** What a control looks like before anyone hovers over it, compared with what is around it. */
export interface Appearance {
  /** Text shown on screen, shortened if long. */
  text: string;
  textColor: Rgb;
  fontWeight: number;
  /** Marks on the control, or on anything inside it, that set it apart. */
  cues: {
    underline: boolean;
    border: boolean;
    background: boolean;
    shadow: boolean;
    /** An image, icon or video. */
    image: boolean;
  };
  /** Whether it is in a navigation bar, menu, tab list or toolbar, where controls are expected. */
  inNavigation: boolean;
  /** Ordinary text in the same block, or null if there is none. */
  neighbour: {
    textColor: Rgb;
    fontWeight: number;
    /** Whether there is enough of it for the control to be part of a sentence. */
    prose: boolean;
  } | null;
}

/** Runs inside the page, so it cannot use anything defined outside it. */
export function describeAppearance(elements: Element[]): Appearance[] {
  const PROSE_LENGTH = 20;
  const interactive = "a[href], button, input, select, textarea, summary, [role=button], [role=link]";
  const navigation =
    "nav, [role=navigation], [role=menu], [role=menubar], [role=tablist], [role=toolbar]";

  // Computed colours come in many notations (rgb, oklch, color-mix...). Painting one pixel converts
  // them all to the same form.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const colors = new Map<string, [number, number, number, number]>();
  const parse = (css: string) => {
    let color = colors.get(css);
    if (!color) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "transparent";
      context.fillStyle = css;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
      color = [r, g, b, a / 255];
      colors.set(css, color);
    }
    return color;
  };
  const over = (css: string, behind: Rgb): Rgb => {
    const [r, g, b, a] = parse(css);
    const mix = (top: number, bottom: number) => Math.round(top * a + bottom * (1 - a));
    return [mix(r, behind[0]), mix(g, behind[1]), mix(b, behind[2])];
  };
  const differs = (a: Rgb, b: Rgb) => a.some((channel, i) => Math.abs(channel - b[i]!) >= 8);

  const backdrops = new Map<Element | null, Rgb>([[null, [255, 255, 255]]]);
  /** Colour of the page at an element, through any transparent backgrounds. */
  const backdropOf = (element: Element | null): Rgb => {
    let color = backdrops.get(element);
    if (!color) {
      color = over(getComputedStyle(element!).backgroundColor, backdropOf(element!.parentElement));
      backdrops.set(element, color);
    }
    return color;
  };

  const hasShadow = (value: string) =>
    value !== "none" &&
    // Commas inside a colour do not separate shadows.
    value.split(/,(?![^(]*\))/).some((shadow) => {
      const color = /^\s*([a-z-]+\([^)]*\))/.exec(shadow)?.[1];
      const lengths = shadow.replace(color ?? "", "").match(/-?[\d.]+(?=px)/g) ?? [];
      return (!color || parse(color)[3] > 0.02) && lengths.some((length) => Number(length) !== 0);
    });

  const shown = (element: Element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });

  const cuesOf = (control: Element): Appearance["cues"] => {
    const cues = { underline: false, border: false, background: false, shadow: false, image: false };
    const behind = backdropOf(control.parentElement);
    for (const element of [control, ...control.querySelectorAll("*")]) {
      if (!shown(element)) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const style = getComputedStyle(element);
      cues.underline ||= style.textDecorationLine.includes("underline");
      cues.background ||= differs(backdropOf(element), behind);
      cues.shadow ||= hasShadow(style.boxShadow);
      cues.image ||=
        element.matches("svg, img, picture, canvas, video") || style.backgroundImage !== "none";
      cues.border ||= ["top", "right", "bottom", "left"].some(
        (side) =>
          parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
          differs(over(style.getPropertyValue(`border-${side}-color`), behind), behind),
      );
    }
    // Icons are often drawn as generated content.
    for (const pseudo of ["::before", "::after"]) {
      const style = getComputedStyle(control, pseudo);
      cues.image ||=
        style.content.startsWith("url(") ||
        (style.content !== "none" && style.backgroundImage !== "none");
    }
    return cues;
  };

  const textNodes = (root: Element) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: { parent: Element; text: string }[] = [];
    while (walker.nextNode()) {
      const text = walker.currentNode.nodeValue!.replace(/\s+/g, " ").trim();
      const parent = walker.currentNode.parentElement!;
      if (text && !parent.matches("script, style, noscript") && shown(parent)) {
        nodes.push({ parent, text });
      }
    }
    return nodes;
  };
  const longest = (nodes: { parent: Element; text: string }[]) =>
    nodes.reduce<{ parent: Element; text: string } | null>(
      (best, node) => (best && best.text.length >= node.text.length ? best : node),
      null,
    );
  const typography = (element: Element) => {
    const style = getComputedStyle(element);
    return {
      textColor: over(style.color, backdropOf(element)),
      fontWeight: Number(style.fontWeight) || 400,
    };
  };

  const blockOf = (element: Element | null) => {
    let block = element;
    while (block?.parentElement && /^(inline|contents)/.test(getComputedStyle(block).display)) {
      block = block.parentElement;
    }
    return block;
  };
  const known = new Set(elements);
  const neighbours = new Map<Element, Appearance["neighbour"]>();
  const neighbourOf = (control: Element): Appearance["neighbour"] => {
    const block = blockOf(control.parentElement);
    if (!block) return null;
    const cached = neighbours.get(block);
    if (cached !== undefined) return cached;

    const plain = textNodes(block).filter(({ parent }) => {
      if (parent.closest(interactive)) return false;
      for (let node: Element | null = parent; node && node !== block; node = node.parentElement) {
        if (known.has(node)) return false;
      }
      return blockOf(parent) === block;
    });
    const main = longest(plain);
    const letters = plain.map(({ text }) => text).join("").replace(/[^\p{L}\p{N}]/gu, "");
    const neighbour = main && {
      ...typography(main.parent),
      prose: letters.length >= PROSE_LENGTH,
    };
    neighbours.set(block, neighbour);
    return neighbour;
  };

  return elements.map((control) => {
    const nodes = textNodes(control);
    // A control that fills its own block is beside the text, not part of a sentence.
    const inline = getComputedStyle(control).display.startsWith("inline");
    const neighbour = neighbourOf(control);
    return {
      text: nodes.map(({ text }) => text).join(" ").slice(0, 200),
      ...typography(longest(nodes)?.parent ?? control),
      cues: cuesOf(control),
      inNavigation: control.closest(navigation) !== null,
      neighbour: neighbour && { ...neighbour, prose: neighbour.prose && inline },
    };
  });
}
