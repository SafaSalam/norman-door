/** What each rule is called in a report. */
export const RULE_NAMES: Record<string, string> = {
  "signifiers/disguised-link": "Links that look like text",
  "signifiers/unmarked-clickable": "Buttons that look like text",
  "signifiers/unlabelled-icon": "Icons without a label",
  "feedback/no-focus-indicator": "Controls that do not show keyboard focus",
  "feedback/no-click-response": "Clicks with no visible response",
  "feedback/slow-click-response": "Slow responses to clicks",
};
