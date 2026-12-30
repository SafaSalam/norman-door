import type { PrincipleId } from "./principles";

/** Principles that have a check. A page can still lack anything for a check to judge. */
export const CHECKED_PRINCIPLES: readonly PrincipleId[] = ["signifiers", "feedback", "constraints"];

/** What each rule is called in a report. */
export const RULE_NAMES: Record<string, string> = {
  "signifiers/disguised-link": "Links that look like text",
  "signifiers/unmarked-clickable": "Buttons that look like text",
  "signifiers/unlabelled-icon": "Icons without a label",
  "feedback/no-focus-indicator": "Controls that do not show keyboard focus",
  "feedback/no-click-response": "Clicks with no visible response",
  "feedback/slow-click-response": "Slow responses to clicks",
  "constraints/wrong-input-type": "Fields that accept the wrong kind of answer",
  "constraints/unmarked-required": "Required fields that are not marked",
  "constraints/missing-limit": "Fields without the limits they need",
};
