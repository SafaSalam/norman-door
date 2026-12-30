import type { PrincipleId } from "./principles";

/** Principles that a vision model judges. The others are measured. */
export const JUDGED_PRINCIPLES: readonly PrincipleId[] = [
  "visibility",
  "affordances",
  "mapping",
  "conceptual-model",
];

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
  "visibility/hidden-action": "Key actions that are hidden",
  "visibility/lost-action": "Key actions that are hard to notice",
  "visibility/hidden-state": "Current state that is not shown",
  "affordances/looks-like-another-control": "Controls that look like something else",
  "affordances/unsupported-action": "Controls that suggest something they cannot do",
  "mapping/far-from-effect": "Controls far from what they affect",
  "mapping/unclear-label": "Labels that do not say what happens",
  "mapping/confusing-order": "Controls in a confusing order",
  "conceptual-model/unclear-purpose": "Unclear purpose",
  "conceptual-model/inconsistent-terms": "Inconsistent names",
  "conceptual-model/misleading-metaphor": "Misleading icons, images or terms",
};
