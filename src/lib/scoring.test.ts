import { describe, expect, it } from "vitest";
import type { Finding, Severity } from "./finding";
import { PRINCIPLES, type PrincipleId } from "./principles";
import { score } from "./scoring";

function finding(
  severity: Severity,
  ruleId = "feedback/example",
  principle: PrincipleId = "feedback",
): Finding {
  return {
    ruleId,
    principle,
    severity,
    message: "Example",
    evidence: { selector: "button", box: { x: 0, y: 0, width: 10, height: 10 } },
    fix: "Example fix",
  };
}

function feedbackScore(findings: Finding[]) {
  const result = score(["feedback"], findings).principles.find((p) => p.principle === "feedback");
  if (result?.status !== "evaluated") throw new Error("feedback was not evaluated");
  return result;
}

describe("score", () => {
  it("gives 100 to an evaluated principle with no findings", () => {
    expect(feedbackScore([])).toMatchObject({ score: 100, deductions: [] });
  });

  it.each([
    ["cosmetic", 97],
    ["minor", 92],
    ["major", 80],
    ["critical", 60],
  ] as const)("takes the fixed penalty for one %s finding", (severity, expected) => {
    expect(feedbackScore([finding(severity)]).score).toBe(expected);
  });

  it("halves the cost of each repeat of a rule, counting the worst first", () => {
    const result = feedbackScore([finding("minor"), finding("major"), finding("major")]);
    // 20 + 20/2 + 8/4
    expect(result.deductions).toEqual([{ ruleId: "feedback/example", count: 3, points: 32 }]);
    expect(result.score).toBe(68);
  });

  it("does not let one widely repeated rule use up the whole score", () => {
    const repeated = Array.from({ length: 500 }, () => finding("major"));
    expect(feedbackScore(repeated).score).toBe(60);
  });

  it("charges different rules in full and lists the largest deduction first", () => {
    const result = feedbackScore([finding("minor", "feedback/a"), finding("major", "feedback/b")]);
    expect(result.score).toBe(72);
    expect(result.deductions.map((d) => d.ruleId)).toEqual(["feedback/b", "feedback/a"]);
  });

  it("never goes below 0", () => {
    const rules = ["a", "b", "c"].map((rule) => finding("critical", `feedback/${rule}`));
    expect(feedbackScore(rules).score).toBe(0);
  });

  it("averages only the evaluated principles", () => {
    const card = score(["feedback", "signifiers"], [finding("critical")]);
    expect(card.overall).toBe(80);
  });

  it("marks unevaluated principles instead of scoring them", () => {
    const card = score(["feedback"], []);
    expect(card.principles.map((p) => p.principle)).toEqual(PRINCIPLES.map((p) => p.id));
    expect(card.principles.filter((p) => p.status === "not-evaluated")).toHaveLength(6);
    expect(card.principles.find((p) => p.principle === "mapping")).toEqual({
      principle: "mapping",
      status: "not-evaluated",
    });
  });

  it("has no overall score when nothing was evaluated", () => {
    expect(score([], []).overall).toBeNull();
  });

  it("keeps an overall 100 for interfaces with no findings", () => {
    const all = PRINCIPLES.map((p) => p.id);
    expect(score(all, []).overall).toBe(100);
    expect(score(all, [finding("cosmetic")]).overall).toBe(99);
  });

  it("gives the same result whatever order findings arrive in", () => {
    const findings = [
      finding("minor", "feedback/a"),
      finding("critical", "feedback/b"),
      finding("cosmetic", "feedback/a"),
      finding("minor", "feedback/c"),
    ];
    const expected = score(["feedback"], findings);
    expect(score(["feedback"], [...findings].reverse())).toEqual(expected);
    expect(score(["feedback"], findings)).toEqual(expected);
  });

  it("rejects a finding for a principle that was not evaluated", () => {
    expect(() => score(["signifiers"], [finding("minor")])).toThrow(/not evaluated/);
  });
});
