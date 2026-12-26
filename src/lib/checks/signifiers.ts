import { VIEWPORT } from "../capture/load";
import type { Control } from "../capture/inventory";
import { contrastRatio, looksSame } from "../color";
import type { Finding, Severity } from "../finding";

/** WCAG's minimum contrast between a link and its surrounding text when colour is the only cue. */
const LINK_CONTRAST = 3;
const BOLDER = 200;

type Problem = Pick<Finding, "ruleId" | "severity" | "message" | "fix">;

const isLink = ({ tag, role }: Control) => tag === "a" || role === "link";
const isButton = ({ tag, role }: Control) => tag === "button" || role === "button";

/** Text to call a control by in a message. */
function nameOf({ label, appearance, tag }: Control): string {
  const name = appearance.text || label;
  return name ? `"${name.length > 40 ? `${name.slice(0, 39)}…` : name}"` : `This ${tag} element`;
}

/** Leaves out disabled controls and ones hidden off screen or in a tiny box for screen readers. */
function canBeSeen({ visible, disabled, box }: Control): boolean {
  return (
    visible && !disabled && box.width > 2 && box.height > 2 && box.x + box.width > 0 && box.y + box.height > 0
  );
}

function hasShapeCue({ appearance: { cues } }: Control): boolean {
  return cues.underline || cues.border || cues.background || cues.shadow || cues.image;
}

/** A link inside a sentence that reads as ordinary text. */
function disguisedLink(control: Control): Problem | null {
  const { neighbour, textColor, fontWeight, inNavigation } = control.appearance;
  if (!isLink(control) || inNavigation || !neighbour?.prose || !control.appearance.text) return null;
  if (hasShapeCue(control)) return null;

  const sameColor = looksSame(textColor, neighbour.textColor);
  const contrast = contrastRatio(textColor, neighbour.textColor);
  if (!sameColor && contrast >= LINK_CONTRAST) return null;

  const bolder = fontWeight - neighbour.fontWeight >= BOLDER;
  const problem = { ruleId: "signifiers/disguised-link", fix: "Underline links that appear inside text." };
  if (sameColor && !bolder) {
    return {
      ...problem,
      severity: "major",
      message: `${nameOf(control)} is a link, but looks the same as the text around it.`,
    };
  }
  return {
    ...problem,
    severity: "minor",
    message: sameColor
      ? `${nameOf(control)} is a link, but bold text is its only sign, which reads as emphasis.`
      : `${nameOf(control)} is a link marked only by colour, and its contrast with the text around it is ${(Math.floor(contrast * 10) / 10).toFixed(1)}:1 (at least ${LINK_CONTRAST}:1 is needed).`,
  };
}

/** A button, or an element with a click handler, that looks like static text. */
function unmarkedClickable(control: Control): Problem | null {
  const { appearance, box, detectedBy, styles } = control;
  const listenerOnly = detectedBy === "listener";
  if (!(listenerOnly || isButton(control)) || appearance.inNavigation) return null;
  // Without text there is nothing to mistake for static text, and it is usually a backdrop.
  if (!appearance.text || hasShapeCue(control)) return null;
  // Click handlers on whole sections are usually for analytics or closing menus.
  if (listenerOnly && box.width * box.height > (VIEWPORT.width * VIEWPORT.height) / 2) return null;

  const { neighbour } = appearance;
  if (neighbour && !looksSame(appearance.textColor, neighbour.textColor)) return null;

  const pointer = styles.cursor === "pointer";
  const severity: Severity = pointer ? "minor" : "major";
  return {
    ruleId: "signifiers/unmarked-clickable",
    severity,
    message: pointer
      ? `${nameOf(control)} responds to clicks, but only the mouse cursor shows it. Touch users get no sign at all.`
      : `${nameOf(control)} responds to clicks, but nothing about it looks clickable.`,
    fix: "Give it a visible cue, such as a border, a background or an underline.",
  };
}

/** An icon with no words, on screen or for screen readers. */
function unlabelledIcon(control: Control): Problem | null {
  if (!(isLink(control) || isButton(control))) return null;
  // Icon fonts put meaningless private-use characters in the text and the label.
  const words = (control.label + control.appearance.text).replace(/[\p{Co}\s]/gu, "");
  if (words) return null;
  return {
    ruleId: "signifiers/unlabelled-icon",
    severity: "major",
    message: `This ${isLink(control) ? "link" : "button"} has no label, so people have to guess what it does.`,
    fix: "Add a visible label, or at least an aria-label.",
  };
}

const RULES = [disguisedLink, unmarkedClickable, unlabelledIcon];

/** Compares what can be clicked with what looks clickable. */
export function checkSignifiers(controls: readonly Control[]): Finding[] {
  return controls.filter(canBeSeen).flatMap((control) =>
    RULES.flatMap((rule): Finding[] => {
      const problem = rule(control);
      if (!problem) return [];
      const { selector, box } = control;
      return [{ ...problem, principle: "signifiers", evidence: { selector, box } }];
    }),
  );
}
