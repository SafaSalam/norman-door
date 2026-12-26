import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PageLoadErrorCode } from "./errors";
import { parseUrl, withPage, type LoadOptions } from "./load";
import { serveFixtures, type FixtureServer } from "./testing/fixture-server";

/** Stands in for a service on a private network: the guard refuses its port. */
let internal: FixtureServer;
let site: FixtureServer;
let options: LoadOptions;

beforeAll(async () => {
  internal = await serveFixtures({ "/": "<h1>Internal</h1>" });
  site = await serveFixtures({
    "/": "<title>Fixture</title><h1>Hello</h1>",
    "/moved": (_, res) => res.writeHead(302, { location: "/" }).end(),
    "/to-internal": (_, res) => res.writeHead(302, { location: internal.url("/") }).end(),
    "/embeds-internal": `<h1>Page</h1><img src="${internal.url("/image")}">
      <iframe src="${internal.url("/frame")}"></iframe>
      <script>
        fetch("${internal.url("/fetch")}", { mode: "no-cors" }).catch(() => {});
        new WebSocket("${internal.url("/socket").replace("http", "ws")}");
      </script>`,
    "/json": (_, res) => res.writeHead(200, { "content-type": "application/json" }).end("{}"),
    "/file": (_, res) =>
      res
        .writeHead(200, { "content-type": "application/zip", "content-disposition": "attachment" })
        .end("zip"),
    "/slow": () => {},
    "/stream": (_, res) => void res.writeHead(200, { "content-type": "text/event-stream" }).write("data: 1\n\n"),
    "/streams": `<script>
      const stream = new EventSource("/stream");
      stream.onmessage = () => { document.title = "open"; };
      stream.onerror = () => { document.title = "closed"; };
    </script>`,
    "/busy": "<h1>Busy</h1><script>setTimeout(() => { for (;;); }, 100)</script>",
    "/drops": (req) => req.socket.destroy(),
  });
  options = {
    allowAddress: (address, port) => address === "127.0.0.1" && port === site.port,
    settleTimeoutMs: 1000,
    sandbox: process.getuid?.() !== 0,
  };
});

afterAll(() => Promise.all([site.close(), internal.close()]));

const heading = (url: string, extra: LoadOptions = {}) =>
  withPage(url, (page) => page.locator("h1").innerText(), { ...options, ...extra });

const failsWith = (code: PageLoadErrorCode) => expect.objectContaining({ name: "PageLoadError", code });

describe("parseUrl", () => {
  it("accepts http and https", () => {
    expect(parseUrl(" https://example.com/a ").href).toBe("https://example.com/a");
    expect(parseUrl("http://example.com").href).toBe("http://example.com/");
  });

  it("fills in a missing scheme", () => {
    expect(parseUrl("example.com/a").href).toBe("https://example.com/a");
    expect(parseUrl("localhost:3000").href).toBe("http://localhost:3000/");
  });

  it.each(["", "not a url", "file:///etc/passwd", "javascript:alert(1)", "https://me:secret@example.com"])(
    "rejects %j",
    (input) => expect(() => parseUrl(input)).toThrow(failsWith("invalid-url")),
  );
});

describe("withPage", { timeout: 30_000 }, () => {
  it("opens a page, following redirects", async () => {
    expect(await heading(site.url("/moved"))).toBe("Hello");
  });

  it("refuses private addresses by default", async () => {
    const before = site.requests.length;
    const defaults = { allowAddress: undefined };
    await expect(heading(site.url("/"), defaults)).rejects.toEqual(failsWith("blocked-address"));
    await expect(heading("https://[::1]/", defaults)).rejects.toEqual(failsWith("blocked-address"));
    expect(site.requests).toHaveLength(before);
  });

  it("refuses a hostname if any of its addresses is private", async () => {
    const resolve = async () => ["1.1.1.1", "10.0.0.1"];
    const attempt = heading("http://rebind.test/", { allowAddress: undefined, resolve });
    await expect(attempt).rejects.toEqual(failsWith("blocked-address"));
  });

  it("connects to the address it checked, resolving only once per connection", async () => {
    const answers = [["127.0.0.1"], ["10.0.0.1"]];
    const resolve = async () => answers.shift() ?? ["10.0.0.1"];
    expect(await heading(`http://rebind.test:${site.port}/`, { resolve })).toBe("Hello");
  });

  it("refuses a redirect to a private address", async () => {
    await expect(heading(site.url("/to-internal"))).rejects.toEqual(failsWith("blocked-address"));
    expect(internal.requests).toEqual([]);
  });

  it("keeps a page's own requests away from private addresses", async () => {
    expect(await heading(site.url("/embeds-internal"))).toBe("Page");
    expect(internal.requests).toEqual([]);
  });

  it("lets the same requests through when their address is allowed", async () => {
    // Shows that the tests above pass because of the guard, not because nothing was requested.
    const allowAddress = (address: string) => address === "127.0.0.1";
    await heading(site.url("/embeds-internal"), { allowAddress });
    expect(new Set(internal.requests)).toEqual(new Set(["/image", "/frame", "/fetch", "/socket"]));
  });

  it.each([
    ["/missing", "http-error"],
    ["/json", "not-html"],
    ["/file", "not-html"],
    ["/drops", "unreachable"],
  ] as const)("reports %s as %s", async (path, code) => {
    await expect(heading(site.url(path))).rejects.toEqual(failsWith(code));
  });

  it("reports a hostname that does not resolve as unreachable", async () => {
    const resolve = () => Promise.reject(new Error("ENOTFOUND"));
    await expect(heading("https://nowhere.test/", { resolve })).rejects.toEqual(failsWith("unreachable"));
  });

  it("times out when the page does not answer", async () => {
    const attempt = heading(site.url("/slow"), { loadTimeoutMs: 500 });
    await expect(attempt).rejects.toEqual(failsWith("timeout"));
  });

  it("times out when the page's scripts never stop", async () => {
    const attempt = heading(site.url("/busy"), { totalTimeoutMs: 3000 });
    await expect(attempt).rejects.toEqual(failsWith("timeout"));
  });
});

describe("goOffline", { timeout: 30_000 }, () => {
  it("cuts connections that are already open", async () => {
    const closed = await withPage(
      site.url("/streams"),
      async (page, goOffline) => {
        await page.waitForFunction(() => document.title === "open");
        await goOffline();
        await page.waitForFunction(() => document.title === "closed", null, { timeout: 5000 });
        return page.title();
      },
      options,
    );
    expect(closed).toBe("closed");
  });
});
