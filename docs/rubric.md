# Scoring rubric

Checks produce findings; the rubric turns them into scores. It is plain arithmetic, so the same
findings always give the same score and every lost point can be traced to a rule.
The code is in [`src/lib/scoring.ts`](../src/lib/scoring.ts).

## Severity

| Severity | Points | Use it when |
|---|---:|---|
| Cosmetic | 3 | People notice it, but it does not slow them down |
| Minor | 8 | People hesitate, then recover on their own |
| Major | 20 | People make mistakes or need several attempts |
| Critical | 40 | People cannot finish the task |

## Principle score

Each evaluated principle starts at 100 and loses points for its findings, down to 0.

Repeats of the same rule cost half as much each time, worst first. Three major findings from one
rule cost 20 + 10 + 5 = 35 points. One mistake in a shared component can appear hundreds of times on
a page, and this stops it from costing more than twice its worst finding.

## Overall score

The overall score is the plain average of the evaluated principles.

- **A principle that was not evaluated has no score** and is left out of the average. Compare overall
  scores only when they cover the same principles.
- **Scores are rounded down**, so 100 always means no findings.

## Limitations

The point values and equal weights are starting judgements, not measured facts. They will be compared
with human ratings in [issue 9](https://github.com/SafaSalam/norman-door/issues/9). An average can
also hide one critical problem, so reports should list findings by severity beside the score.
