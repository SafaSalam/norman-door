import { captureOpenPage, type Capture } from "./capture";
import { interact, type Interactions } from "./capture/interact";
import { withPage, type LoadOptions } from "./capture/load";
import { checkFeedback, hasFeedbackEvidence } from "./checks/feedback";
import { checkSignifiers } from "./checks/signifiers";
import type { Finding } from "./finding";
import type { PrincipleId } from "./principles";
import { score, type Scorecard } from "./scoring";

export interface Evaluation {
  capture: Capture;
  interactions: Interactions;
  findings: Finding[];
  scorecard: Scorecard;
}

/** Loads a URL and scores it on every principle that has a check so far. */
export async function evaluate(url: string, options?: LoadOptions): Promise<Evaluation> {
  const { capture, interactions } = await withPage(
    url,
    async (page, goOffline) => {
      const capture = await captureOpenPage(page);
      await goOffline();
      return { capture, interactions: await interact(page, capture.controls) };
    },
    options,
  );

  const evaluated: PrincipleId[] = ["signifiers"];
  if (hasFeedbackEvidence(interactions)) evaluated.push("feedback");
  const findings = [...checkSignifiers(capture.controls), ...checkFeedback(interactions)];
  return { capture, interactions, findings, scorecard: score(evaluated, findings) };
}
