import type { PrincipleId } from "./principles";

/** Ordered from least to most severe. */
export const SEVERITIES = ["cosmetic", "minor", "major", "critical"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Position in CSS pixels, relative to the top left of the page. */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Evidence {
  /** CSS selector of the element. Page-wide findings use "html". */
  selector: string;
  box: BoundingBox;
}

export interface Finding {
  /** The check that produced this, such as "feedback/no-click-response". */
  ruleId: string;
  principle: PrincipleId;
  severity: Severity;
  message: string;
  evidence: Evidence;
  /** What to change to resolve the finding. */
  fix: string;
}
