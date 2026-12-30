# Norman Door

[![CI](https://github.com/SafaSalam/norman-door/actions/workflows/ci.yml/badge.svg)](https://github.com/SafaSalam/norman-door/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33)

An evaluator that will score live web interfaces against Don Norman's design principles and explain
every point it takes off.

It is named after the [Norman door](https://en.wikipedia.org/wiki/Norman_door): a door whose design
tells you to push when you need to pull.

| Scores by principle | Problems, marked on the page |
| --- | --- |
| ![Scores by principle](docs/screenshots/report.jpg) | ![Problems, marked on the page](docs/screenshots/problems.jpg) |

<sub>A report on a made-up bakery page, with the AI checks turned off.</sub>

> **Status:** early development. All seven principles can be evaluated. The scores have not been
> compared with human ratings yet. Progress is tracked in the [issues](https://github.com/SafaSalam/norman-door/issues).

## The idea

A screenshot can't show whether a button responds. Norman Door will open a page in a real browser,
interact with it, and record what happens.

| Principle | Question | Method |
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
| `ANTHROPIC_API_KEY` | Turns on the AI checks, below. |
| `AI_CHECKS=off` | Turns them off even if there is a key. |
| `ALLOW_PRIVATE_ADDRESSES=true` | Lets you evaluate sites on your own machine or network. Never set it on a public server. |
| `CHROMIUM_SANDBOX=off` | Needed where Chromium cannot start its sandbox, such as when running as root. Use it only if the whole app is already isolated. |

### AI checks

Four of the principles need a vision model. Without one they are left out and everything else works.
To turn them on, put a [Claude API key](https://platform.claude.com/) in a file named `.env.local`,
which git ignores:

```bash
ANTHROPIC_API_KEY=your-key
```

Or sign in with `ant auth login` (ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)
and set `AI_CHECKS=on`.

Each evaluation then makes one paid request, and sends the page's screenshot, address and control
labels to Anthropic. Do not evaluate pages that show private information.

The checks that CI runs are:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```
