import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveFixtures, type FixtureServer } from "../capture/testing/fixture-server";
import { evaluate, type Evaluation } from "../evaluate";

const page = (body: string) => `<!doctype html><title>Fixture</title>
<style>
  body { color: #222; background: #fff; font: 16px sans-serif }
  .bare { all: unset }
  .plain { color: inherit; text-decoration: none }
  .clip { position: absolute; width: 1px; height: 1px; overflow: hidden }
  @font-face { font-family: icons; src: local("none") }
</style>${body}
<script>
  for (const element of document.querySelectorAll("[data-click]")) {
    element.addEventListener("click", () => {});
  }
</script>`;

const icon = `<svg width="16" height="16"><circle cx="8" cy="8" r="8"/></svg>`;

const GOOD = page(`
  <a class="plain clip" href="#main">Skip to content</a>
  <nav><a class="plain" href="/a">Products</a> <button class="bare">More</button></nav>
  <p>Our long explanation has an <a href="/b">ordinary link</a> in the middle of it.</p>
  <p>Our long explanation has a <a class="plain" style="border-bottom:1px solid" href="/c">bordered link</a> in it.</p>
  <p>Our long explanation has a <a class="plain" style="color:oklch(0.65 0.25 25)" href="/d">bright link</a> in it.</p>
  <p>Our long explanation has a <a class="plain" href="/e"><u>nested underline</u></a> in the middle.</p>
  <a class="plain" href="/f">A link on its own</a>
  <button>Default button</button>
  <button class="bare" style="background:#eee">Filled button</button>
  <button class="bare" style="box-shadow:0 1px 3px rgb(0 0 0 / .4)">Raised button</button>
  <button class="bare">${icon} Settings</button>
  <button aria-label="Close">${icon}</button>
  <div data-click><span style="background:#06c;color:#fff">Styled inside</span></div>
  <div data-click style="height:900px">A whole section with a click handler for analytics</div>
  <p>Text beside it <span data-click style="color:#06c">coloured action</span></p>
  <button class="bare" disabled>Unavailable</button>
  <button class="bare" style="display:none">Hidden</button>
`);

const BAD = page(`
  <p>Our long explanation has a <a id="same" class="plain" href="/a">hidden link</a> in the middle of it.</p>
  <p>Our long explanation has a <a id="bold" class="plain" style="font-weight:700" href="/b">bold link</a> in it.</p>
  <p>Our long explanation has a <a id="faint" class="plain" style="color:#00008b" href="/c">dark blue link</a> in it.</p>
  <button id="button" class="bare" style="cursor:default">Save changes</button>
  <div id="pointer" data-click style="cursor:pointer">Open details</div>
  <div id="shadowless" data-click style="box-shadow:0 0 0 0 rgb(0 0 0 / 0), 0 0 rgb(0 0 0 / 0)">Transparent shadow</div>
  <div id="blended" data-click style="background:#fff;border:1px solid #fff">Blends in</div>
  <button id="icon">${icon}</button>
  <a id="font" href="/d" style="font-family:icons">\u{e001}</a>
`);

let site: FixtureServer;
const signifiers = ({ findings }: Evaluation) => findings.filter((f) => f.principle === "signifiers");
const scoreOf = ({ scorecard }: Evaluation) =>
  scorecard.principles.find((p) => p.principle === "signifiers");

let good: Evaluation;
let bad: Evaluation;

beforeAll(async () => {
  site = await serveFixtures({ "/good": GOOD, "/bad": BAD });
  const options = {
    allowAddress: (address: string, port: number) => address === "127.0.0.1" && port === site.port,
    sandbox: process.getuid?.() !== 0,
  };
  [good, bad] = await Promise.all([
    evaluate(site.url("/good"), options),
    evaluate(site.url("/bad"), options),
  ]);
}, 60_000);

afterAll(() => site.close());

describe("checkSignifiers", () => {
  it("finds nothing wrong when controls look like controls", () => {
    expect(good.capture.controls.length).toBeGreaterThan(14);
    expect(signifiers(good)).toEqual([]);
  });

  it("reports each misleading control with its severity", () => {
    expect(signifiers(bad).map((f) => [f.evidence.selector, f.ruleId, f.severity])).toEqual([
      ["#same", "signifiers/disguised-link", "major"],
      ["#bold", "signifiers/disguised-link", "minor"],
      ["#faint", "signifiers/disguised-link", "minor"],
      ["#button", "signifiers/unmarked-clickable", "major"],
      ["#pointer", "signifiers/unmarked-clickable", "minor"],
      ["#shadowless", "signifiers/unmarked-clickable", "major"],
      ["#blended", "signifiers/unmarked-clickable", "major"],
      ["#icon", "signifiers/unlabelled-icon", "major"],
      ["#font", "signifiers/unlabelled-icon", "major"],
    ]);
  });

  it("gives evidence and a fix for every finding", () => {
    for (const { evidence, message, fix } of signifiers(bad)) {
      expect(evidence.box.width).toBeGreaterThan(0);
      expect(message).not.toBe("");
      expect(fix).not.toBe("");
    }
    expect(signifiers(bad)[0]?.message).toContain('"hidden link"');
  });

  it("turns the findings into a score", () => {
    expect(scoreOf(good)).toMatchObject({ score: 100 });
    // Links 20 + 4 + 2, clickables 20 + 10 + 5 + 1, icons 20 + 10
    expect(scoreOf(bad)).toMatchObject({ score: 8 });
  });
});
