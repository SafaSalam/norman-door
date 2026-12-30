import { captureOpenPage, type Capture } from "./capture";
import { interact, type Interactions } from "./capture/interact";
import { withPage, type LoadOptions } from "./capture/load";
import { checkConstraints, hasFields } from "./checks/constraints";
import { checkFeedback, hasFeedbackEvidence } from "./checks/feedback";
import { checkSignifiers } from "./checks/signifiers";
import type { Finding } from "./finding";
import type { Judge, Judgement } from "./judge";
import type { PrincipleId } from "./principles";
import { JUDGED_PRINCIPLES } from "./rules";
import { score, type Scorecard } from "./scoring";

export interface Evaluation {
  capture: Capture;
  interactions: Interactions;
  judgement: Judgement | { status: "off" };
  findings: Finding[];
  scorecard: Scorecard;
}

export interface EvaluateOptions extends LoadOptions {
  /** Judges the principles that cannot be measured. Without it they are not evaluated. */
  judge?: Judge;
}

/** Loads a URL and scores it on every principle that can be evaluated. */
export async function evaluate(url: string, options: EvaluateOptions = {}): Promise<Evaluation> {
  const { judge, ...loadOptions } = options;
  const abandoned = new AbortController();
  let judging: Promise<Judgement> | undefined;
  let capture: Capture;
  let interactions: Interactions;
  try {
    ({ capture, interactions } = await withPage(
      url,
      async (page, goOffline) => {
        const capture = await captureOpenPage(page);
        // The judge only needs the capture, so it can work while the controls are tried.
        judging = judge?.(capture, abandoned.signal);
        await goOffline();
        return { capture, interactions: await interact(page, capture.controls) };
      },
      loadOptions,
    ));
  } catch (error) {
    abandoned.abort();
    throw error;
  }
  const judgement = (await judging) ?? ({ status: "off" } as const);

  const evaluated: PrincipleId[] = ["signifiers"];
  if (hasFeedbackEvidence(interactions)) evaluated.push("feedback");
  if (hasFields(capture.controls)) evaluated.push("constraints");
  if (judgement.status === "done") evaluated.push(...JUDGED_PRINCIPLES);
  const findings = [
    ...checkSignifiers(capture.controls),
    ...checkFeedback(interactions),
    ...(evaluated.includes("constraints") ? checkConstraints(capture.controls) : []),
    ...(judgement.status === "done" ? judgement.findings : []),
  ];
  return { capture, interactions, judgement, findings, scorecard: score(evaluated, findings) };
}
