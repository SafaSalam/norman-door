import type { Finding, Severity } from "./finding";
import { PRINCIPLES, type PrincipleId } from "./principles";

/** Points one finding takes off its principle's score. See docs/rubric.md. */
export const PENALTIES: Record<Severity, number> = {
  cosmetic: 3,
  minor: 8,
  major: 20,
  critical: 40,
};

/** Each repeat of a rule costs this fraction of what it would have cost one place earlier. */
export const REPEAT_FACTOR = 0.5;

export interface Deduction {
  ruleId: string;
  count: number;
  points: number;
}

export type PrincipleScore =
  | {
      principle: PrincipleId;
      status: "evaluated";
      score: number;
      /** What the score lost and why, largest first. */
      deductions: Deduction[];
    }
  | { principle: PrincipleId; status: "not-evaluated" };

export interface Scorecard {
  /** Mean of the evaluated principles, or null if none were evaluated. */
  overall: number | null;
  /** One entry per principle, in the order of PRINCIPLES. */
  principles: PrincipleScore[];
}

function deductionsFor(findings: Finding[]): Deduction[] {
  const penaltiesByRule = new Map<string, number[]>();
  for (const { ruleId, severity } of findings) {
    const penalties = penaltiesByRule.get(ruleId) ?? [];
    penalties.push(PENALTIES[severity]);
    penaltiesByRule.set(ruleId, penalties);
  }

  // Sorting makes the result independent of the order findings arrive in.
  return [...penaltiesByRule]
    .map(([ruleId, penalties]) => ({
      ruleId,
      count: penalties.length,
      points: penalties
        .sort((a, b) => b - a)
        .reduce((total, penalty, repeat) => total + penalty * REPEAT_FACTOR ** repeat, 0),
    }))
    .sort((a, b) => b.points - a.points || (a.ruleId < b.ruleId ? -1 : 1));
}

/**
 * Scores the principles that were evaluated. `evaluated` is separate from `findings` because an
 * evaluated principle with no findings scores 100, while one that was never checked has no score.
 */
export function score(evaluated: Iterable<PrincipleId>, findings: readonly Finding[]): Scorecard {
  const evaluatedIds = new Set(evaluated);
  const stray = findings.find((finding) => !evaluatedIds.has(finding.principle));
  if (stray) {
    throw new Error(`${stray.ruleId} reported a finding for "${stray.principle}", which was not evaluated`);
  }

  const exactScores: number[] = [];
  const principles = PRINCIPLES.map(({ id }): PrincipleScore => {
    if (!evaluatedIds.has(id)) return { principle: id, status: "not-evaluated" };

    const deductions = deductionsFor(findings.filter((finding) => finding.principle === id));
    const lost = deductions.reduce((total, { points }) => total + points, 0);
    const exact = Math.max(0, 100 - lost);
    exactScores.push(exact);
    return { principle: id, status: "evaluated", score: Math.floor(exact), deductions };
  });

  // Rounding down keeps 100 for interfaces with no findings at all.
  const overall =
    exactScores.length === 0
      ? null
      : Math.floor(exactScores.reduce((total, exact) => total + exact, 0) / exactScores.length);

  return { overall, principles };
}
