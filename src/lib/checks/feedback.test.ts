import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveFixtures, type FixtureServer } from "../capture/testing/fixture-server";
import { evaluate, type Evaluation } from "../evaluate";

const page = (body: string) => `<!doctype html><title>Fixture</title>
<style>
  body { font: 16px sans-serif }
  /* No built-in hover, press or focus styles, so only what a fixture adds can show. */
  button { all: unset; display: block; margin: 8px; padding: 4px; border: 1px solid #333 }
  button:focus-visible { outline: 3px solid #06c }
  .no-focus:focus-visible { outline: none }
  .hover:hover { background: #ddd }
  .press:active { background: #ddd }
</style>${body}`;

const GOOD = page(`
  <a href="/next">Link with the default focus ring</a>
  <input aria-label="Name" style="outline:none">
  <button onclick="this.textContent = 'Saved'">Changes its text</button>
  <button class="press">Shows the press</button>
  <button onclick="document.querySelector('dialog').showModal()">Opens a dialog</button>
  <dialog>Hello</dialog>
  <button onclick="alert('Hi')">Alerts</button>
  <button onclick="window.open('/popup')">Opens a window</button>
  <button onclick="fetch('/data')">Loads data</button>
  <button onclick="document.querySelector('input').focus()">Moves the focus</button>
  <button aria-current="page">Already here</button>
  <details><summary>More</summary>Details</details>
  <div onclick="1">Handler without a pointer cursor</div>
`);

const BAD = page(`
  <canvas width="60" height="60"></canvas>
  <script>
    let turn = 0;
    const context = document.querySelector("canvas").getContext("2d");
    setInterval(() => {
      context.fillStyle = "hsl(" + (turn += 47) + " 90% 50%)";
      context.fillRect(0, 0, 60, 60);
    }, 40);
  </script>
  <button onclick="this.nextElementSibling.showModal()">Dialog</button><dialog>Hello</dialog>
  <button id="dead">Dead</button>
  <button id="hover" class="hover">Only hovers</button>
  <button id="slow" onclick="setTimeout(() => { this.textContent = 'Finally' }, 750)">Slow</button>
  <button id="focus" class="no-focus press">No focus ring</button>
  <button id="twin">Dead</button>
`);

const RISKY = page(`
  <a href="/followed">Follow</a>
  <form action="/submitted"><button>Go</button></form>
  <form action="/submitted" method="post"><button id="save" type="button" onclick="this.form.submit()">Save</button></form>
  <button onclick="fetch('/deleted', { method: 'DELETE' })">Delete account</button>
  <button onclick="location.href = '/navigated'">Navigates</button>
  <button onclick="navigator.sendBeacon('/beacon')">Beacon</button>
  <button onclick="fetch('/fetched', { method: 'POST' }); this.textContent = 'Clicked'">Fetches</button>
  <button onclick="this.textContent = 'Still here'">Last</button>
`);

let site: FixtureServer;
let good: Evaluation;
let bad: Evaluation;
let risky: Evaluation;

beforeAll(async () => {
  site = await serveFixtures({ "/good": GOOD, "/bad": BAD, "/risky": RISKY });
  const options = {
    allowAddress: (address: string, port: number) => address === "127.0.0.1" && port === site.port,
    sandbox: process.getuid?.() !== 0,
  };
  // One at a time, because response times are measured.
  good = await evaluate(site.url("/good"), options);
  bad = await evaluate(site.url("/bad"), options);
  risky = await evaluate(site.url("/risky"), options);
}, 90_000);

afterAll(() => site.close());

const feedback = ({ findings }: Evaluation) => findings.filter((f) => f.principle === "feedback");
const responses = ({ interactions }: Evaluation) =>
  Object.fromEntries(interactions.clicked.map((c) => [c.control.label, c.response]));

describe("checkFeedback", () => {
  it("finds nothing wrong when controls respond", () => {
    expect(feedback(good)).toEqual([]);
    expect(responses(good)).toEqual({
      "Changes its text": "visible",
      "Shows the press": "visible",
      "Opens a dialog": "visible",
      Alerts: "other",
      "Opens a window": "other",
      "Loads data": "other",
      "Moves the focus": "other",
      More: "visible",
    });
  });

  it("reports controls that do not respond, despite movement elsewhere on the page", () => {
    expect(feedback(bad).map((f) => [f.evidence.selector, f.ruleId, f.severity])).toEqual([
      ["#focus", "feedback/no-focus-indicator", "major"],
      ["#dead", "feedback/no-click-response", "major"],
      ["#hover", "feedback/no-click-response", "minor"],
      ["#slow", "feedback/slow-click-response", "minor"],
    ]);
  });

  it("scores feedback", () => {
    const result = bad.scorecard.principles.find((p) => p.principle === "feedback");
    // 20 for focus, 20 + 4 for clicks, 8 for the slow response
    expect(result).toMatchObject({ status: "evaluated", score: 48 });
  });

  it("never lets a click reach the site", () => {
    expect(site.requests.filter((path) => path !== "/favicon.ico")).toEqual(["/good", "/bad", "/risky"]);
  });

  it("skips links, submissions and risky labels, and stays on the page", () => {
    expect(responses(risky)).toEqual({
      Save: "other",
      Navigates: "other",
      Beacon: "none",
      Fetches: "visible",
      Last: "visible",
    });
  });
});
