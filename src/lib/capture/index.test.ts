import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { capturePage, MAX_SCREENSHOT, type Capture } from ".";
import { MAX_CONTROLS } from "./inventory";
import type { LoadOptions } from "./load";
import { withPage } from "./load";
import { serveFixtures, type FixtureServer } from "./testing/fixture-server";

const CONTROLS = `<!doctype html><title>Controls</title>
<style>body { margin: 0 } #save { position: absolute; left: 40px; top: 1500px; width: 120px; height: 30px }</style>
<nav><a href="/a">Home</a><a>Not a link</a></nav>
<form>
  <label for="email">Email address</label><input id="email" type="email">
  <input type="hidden" name="token">
  <button disabled>Send</button>
</form>
<button id="save">Save</button>
<button aria-label="Close"><svg width="10" height="10"></svg></button>
<button style="display:none">Hidden</button>
<div role="switch" aria-checked="false" tabindex="0">Dark mode</div>
<div id="card">Open card</div>
<div id="property">Property handler</div>
<div id="delegate"><button id="inner"><span id="deep">Inner</span></button></div>
<p>Plain text</p>
<script>
  for (const id of ["card", "delegate", "deep"]) {
    document.getElementById(id).addEventListener("click", () => {});
  }
  document.getElementById("property").onclick = () => {};
  document.addEventListener("click", () => {});
</script>`;

let site: FixtureServer;
let options: LoadOptions;
let capture: Capture;

beforeAll(async () => {
  site = await serveFixtures({
    "/controls": CONTROLS,
    "/huge": `<body style="margin:0"><div style="height:50000px"></div>${"<button>x</button>".repeat(MAX_CONTROLS + 5)}`,
  });
  options = {
    allowAddress: (address, port) => address === "127.0.0.1" && port === site.port,
    sandbox: process.getuid?.() !== 0,
  };
  capture = await capturePage(site.url("/controls"), options);
}, 30_000);

afterAll(() => site.close());

const control = (label: string) => capture.controls.find((c) => c.label === label);
/** Width and height from a PNG header. */
const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

describe("capturePage", { timeout: 30_000 }, () => {
  it("records the page's address, title and full height", () => {
    expect(capture.url).toBe(site.url("/controls"));
    expect(capture.title).toBe("Controls");
    const { png, width, height, truncated } = capture.screenshot;
    expect(pngSize(png)).toEqual({ width, height });
    expect(height).toBeGreaterThanOrEqual(1530);
    expect(truncated).toBe(false);
  });

  it("finds each control once, in document order", () => {
    expect(capture.controls.map((c) => [c.tag, c.detectedBy])).toEqual([
      ["a", "semantic"],
      ["input", "semantic"],
      ["button", "semantic"],
      ["button", "semantic"],
      ["button", "semantic"],
      ["button", "semantic"],
      ["div", "semantic"],
      ["div", "listener"],
      ["div", "listener"],
      ["button", "semantic"],
    ]);
    expect(capture.controlsTruncated).toBe(false);
  });

  it("uses the browser's accessible roles and names", () => {
    expect(control("Home")?.role).toBe("link");
    expect(control("Email address")?.role).toBe("textbox");
    expect(control("Close")?.role).toBe("button");
    expect(control("Dark mode")?.role).toBe("switch");
  });

  it("records state, position and styles", () => {
    expect(control("Send")?.disabled).toBe(true);
    expect(control("Save")).toMatchObject({
      selector: "#save",
      visible: true,
      disabled: false,
      box: { x: 40, y: 1500, width: 120, height: 30 },
      styles: { hasBorder: true },
    });
    expect(control("Home")?.styles).toMatchObject({ cursor: "pointer", textDecorationLine: "underline" });
    expect(capture.controls.filter((c) => !c.visible)).toHaveLength(1);
  });

  it("gives every control a selector that matches only it", async () => {
    const selectors = capture.controls.map((c) => c.selector);
    expect(new Set(selectors).size).toBe(selectors.length);
    const counts = await withPage(
      site.url("/controls"),
      (page) => page.evaluate((all) => all.map((s) => document.querySelectorAll(s).length), selectors),
      options,
    );
    expect(counts).toEqual(selectors.map(() => 1));
  });

  it("cuts very large pages short and says so", async () => {
    const huge = await capturePage(site.url("/huge"), options);
    expect(huge.controls).toHaveLength(MAX_CONTROLS);
    expect(huge.controlsTruncated).toBe(true);
    expect(huge.screenshot.truncated).toBe(true);
    expect(pngSize(huge.screenshot.png).height).toBe(MAX_SCREENSHOT.height);
  });
});
