# Norman Door

[![CI](https://github.com/SafaSalam/norman-door/actions/workflows/ci.yml/badge.svg)](https://github.com/SafaSalam/norman-door/actions/workflows/ci.yml)

An evaluator that will score live web interfaces against Don Norman's design principles and explain
every point it takes off.

It is named after the [Norman door](https://en.wikipedia.org/wiki/Norman_door): a door whose design
tells you to push when you need to pull.

> **Status:** early development. You can evaluate a page for signifiers, feedback and constraints; the other four principles are not
> checked yet.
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

[docs/checks.md](docs/checks.md) lists what each finished check reports.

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

## Page capture

`capturePage` in [`src/lib/capture`](src/lib/capture) opens a URL in Chromium and returns a full-page
screenshot and every control it finds, with its accessible role and name, position and styles.

- **Private networks are off limits.** All browser traffic goes through a local proxy that resolves
  each hostname, refuses non-public addresses and connects only to the address it checked. This also
  covers redirects, subresources and DNS records that change.
- **Chromium's sandbox is on by default.** It cannot run as root, so run the app as another user.
- **Not covered yet:** controls inside iframes and shadow roots.

## Development

Requires Node.js 22.12 or later.

```bash
npm install
npx playwright install chromium
npm run dev
```

Then open <http://localhost:3000> and enter a web address.

| Variable | Effect |
|---|---|
| `ALLOW_PRIVATE_ADDRESSES=true` | Lets you evaluate sites on your own machine or network. Never set it on a public server. |
| `CHROMIUM_SANDBOX=off` | Needed where Chromium cannot start its sandbox, such as when running as root. Use it only if the whole app is already isolated. |

The checks that CI runs are:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```
