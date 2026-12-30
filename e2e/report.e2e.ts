import { spawn, type ChildProcess } from "node:child_process";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { serveFixtures, type FixtureServer } from "../src/lib/capture/testing/fixture-server";
import { evaluate } from "../src/lib/evaluate";

// Runs against the production build, so run `npm run build` first.
const PORT = 3457;
const APP = `http://127.0.0.1:${PORT}`;
const root = process.getuid?.() === 0;

const BAD = `<!doctype html><title>Confusing page</title>
<p style="margin-top:1200px">Our long explanation has a
<a id="link" href="/x" style="color:inherit;text-decoration:none;font-weight:700">bold link</a> in it.</p>
<button id="save" style="all:unset">Save changes</button>`;

let app: ChildProcess;
let site: FixtureServer;
let browser: Browser;
let page: Page;

beforeAll(async () => {
  site = await serveFixtures({
    "/bad": BAD,
    "/good": "<!doctype html><title>Clear page</title><button>Save</button>",
  });
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: {
      ...process.env,
      AI_CHECKS: "off",
      ALLOW_PRIVATE_ADDRESSES: "true",
      CHROMIUM_SANDBOX: root ? "off" : "on",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await vi.waitFor(() => fetch(APP), { timeout: 20_000, interval: 100 });
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  app?.kill();
  await site?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  await page.goto(APP);
});
afterEach(() => page.close());

async function submit(url: string) {
  await page.getByLabel("Web page to evaluate").fill(url);
  await page.keyboard.press("Enter");
}

it("shows a score and the problems, most severe first", async () => {
  await submit(site.url("/bad"));
  const heading = page.getByRole("heading", { name: "Confusing page" });
  await heading.waitFor({ timeout: 20_000 });
  expect(await heading.evaluate((node) => node === document.activeElement)).toBe(true);
  expect(await page.locator(".verdict").innerText()).toBe(
    "66 out of 100, from 2 of 7 principles. 4 problems found in 2 controls.",
  );
  expect(await page.getByText("Not checked:").innerText()).toBe(
    "Not checked: visibility, affordances, mapping, conceptual model. These need an AI model, which is not set up on this server.",
  );
  expect(await page.getByText("Nothing to check").innerText()).toBe(
    "Nothing to check on this page: constraints.",
  );
  expect(await page.locator(".findings .severity").allInnerTexts()).toEqual([
    "Major",
    "Major",
    "Major",
    "Minor",
  ]);
});

it("finds a problem on the screenshot by keyboard", async () => {
  await submit(site.url("/bad"));
  const problem = page.getByRole("button", { name: /Save changes.*looks clickable/ });
  await problem.waitFor({ timeout: 20_000 });
  await problem.focus();
  await page.keyboard.press("Enter");
  expect(await problem.getAttribute("aria-pressed")).toBe("true");

  const marker = page.locator(".marker[data-selected=true]");
  await expect
    .poll(() =>
      marker.evaluate((node) => {
        const frame = node.closest(".screenshot")!.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        return box.top >= frame.top && box.bottom <= frame.bottom;
      }),
    )
    .toBe(true);
});

it("says when nothing was found", async () => {
  await submit(site.url("/good"));
  await page.getByText("No problems found.").waitFor({ timeout: 20_000 });
  expect(await page.locator(".verdict").innerText()).toContain("100 out of 100");
});

it("explains a failure and returns to the field", async () => {
  await submit(site.url("/missing"));
  await page.getByText("The site answered with an error (HTTP 404)").waitFor({ timeout: 20_000 });
  const field = page.getByLabel("Web page to evaluate");
  expect(await field.evaluate((node) => node === document.activeElement)).toBe(true);
  expect(await field.inputValue()).toBe(site.url("/missing"));
});

it("passes its own checks", async () => {
  const { findings } = await evaluate(APP, { allowAddress: () => true, sandbox: !root });
  expect(findings).toEqual([]);
});
