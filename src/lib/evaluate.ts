import { capturePage, type Capture } from "./capture";
import type { LoadOptions } from "./capture/load";
import { checkSignifiers } from "./checks/signifiers";
import type { Finding } from "./finding";
import { score, type Scorecard } from "./scoring";

export interface Evaluation {
  capture: Capture;
  findings: Finding[];
  scorecard: Scorecard;
}

/** Loads a URL and scores it on every principle that has a check so far. */
export async function evaluate(url: string, options?: LoadOptions): Promise<Evaluation> {
  const capture = await capturePage(url, options);
  const findings = checkSignifiers(capture.controls);
  return { capture, findings, scorecard: score(["signifiers"], findings) };
}
