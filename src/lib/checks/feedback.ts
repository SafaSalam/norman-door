import { nameOf } from "../capture/controls";
import type { Interactions } from "../capture/interact";
import type { Control } from "../capture/inventory";
import type { Finding } from "../finding";

/** Beyond this, a response no longer feels like the result of the click. */
const SLOW_MS = 400;

type Problem = Pick<Finding, "ruleId" | "severity" | "message" | "fix">;

function finding({ selector, box }: Control, problem: Problem): Finding {
  return { ...problem, principle: "feedback", evidence: { selector, box } };
}

/** Judges whether controls show that they noticed the person using them. */
export function checkFeedback({ focused, clicked }: Interactions): Finding[] {
  const findings: Finding[] = [];

  for (const { control, indicated } of focused) {
    if (indicated) continue;
    findings.push(
      finding(control, {
        ruleId: "feedback/no-focus-indicator",
        severity: "major",
        message: `${nameOf(control)} looks the same when it has keyboard focus, so keyboard users cannot tell where they are.`,
        fix: "Give it a visible :focus-visible style, such as an outline.",
      }),
    );
  }

  for (const { control, hover, response, unchangedMs } of clicked) {
    if (response === "none") {
      findings.push(
        finding(control, {
          ruleId: "feedback/no-click-response",
          severity: hover ? "minor" : "major",
          message: `Nothing on screen changed within a second of clicking ${nameOf(control)}.`,
          fix: "Show that the click worked, for example with a pressed state, a message or a progress indicator.",
        }),
      );
    } else if (response === "visible" && unchangedMs >= SLOW_MS) {
      findings.push(
        finding(control, {
          ruleId: "feedback/slow-click-response",
          severity: "minor",
          message: `${nameOf(control)} took more than ${SLOW_MS / 1000} seconds to respond to a click.`,
          fix: "Show a pressed state or a progress indicator straight away.",
        }),
      );
    }
  }
  return findings;
}

/** Whether enough was tried to give a score. */
export function hasFeedbackEvidence({ focused, clicked }: Interactions): boolean {
  return focused.length > 0 || clicked.some(({ response }) => response !== "other");
}
