# Norman Door

[![CI](https://github.com/SafaSalam/norman-door/actions/workflows/ci.yml/badge.svg)](https://github.com/SafaSalam/norman-door/actions/workflows/ci.yml)

An evaluator that will score live web interfaces against Don Norman's design principles and explain
every point it takes off.

It is named after the [Norman door](https://en.wikipedia.org/wiki/Norman_door): a door whose design
tells you to push when you need to pull.

> **Status:** early development. The scoring rubric is in place; evaluating pages is not built yet.
> Progress is tracked in the [issues](https://github.com/SafaSalam/norman-door/issues).

## The idea

A screenshot can't show whether a button responds. Norman Door will open a page in a real browser,
interact with it, and record what happens.

| Principle | Question | Planned method |
|---|---|---|
| Visibility | Are key actions on screen, or buried in menus? | Vision model |
| Feedback | Does anything visibly change soon after an action? | Measured |
| Affordances | Do the controls support the actions people need, by mouse and keyboard? | Vision model |
| Signifiers | Do clickable things look clickable? | Measured |
| Mapping | Are controls near what they affect, with clear labels? | Vision model |
| Constraints | Do forms prevent mistakes before they happen? | Measured |
| Conceptual model | Does the page make clear what it is and how it works? | Vision model |

Two rules guide the design:

- **Every finding needs evidence:** the element, its severity and a suggested fix.
- **Scores must earn trust:** they come from a [fixed rubric](docs/rubric.md) and will be compared with human ratings.

## Planned architecture

```mermaid
flowchart LR
  URL --> Browser[Playwright page capture]
  Browser --> Checks[Measured checks]
  Browser --> Vision[Vision model]
  Checks --> Findings
  Vision --> Findings
  Findings --> Rubric[Fixed rubric]
  Rubric --> Report[Scores and annotated screenshot]
```

## Development

Requires Node.js 22.12 or later.

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>. The checks that CI runs are:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
