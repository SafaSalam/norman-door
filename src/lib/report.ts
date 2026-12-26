import type { Evaluation } from "./evaluate";
import { SEVERITIES, type Finding } from "./finding";
import type { Scorecard } from "./scoring";

/** An evaluation in the form the browser receives it. */
export interface Report {
  url: string;
  title: string;
  scorecard: Scorecard;
  /** Most severe first. */
  findings: Finding[];
  controlCount: number;
  controlsTruncated: boolean;
  /** How much was tried when checking feedback. */
  tried: { clicked: number; clickable: number; focused: number };
  screenshot: { src: string; width: number; height: number; truncated: boolean };
}

export interface ReportError {
  error: { message: string };
}

export function toReport({ capture, interactions, findings, scorecard }: Evaluation): Report {
  const { png, width, height, truncated } = capture.screenshot;
  return {
    url: capture.url,
    title: capture.title,
    scorecard,
    findings: findings.toSorted(
      (a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity),
    ),
    controlCount: capture.controls.length,
    controlsTruncated: capture.controlsTruncated,
    tried: {
      clicked: interactions.clicked.length,
      clickable: interactions.clickable,
      focused: interactions.focused.length,
    },
    screenshot: { src: `data:image/png;base64,${png.toString("base64")}`, width, height, truncated },
  };
}
