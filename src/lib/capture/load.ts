import { chromium, errors, type Browser, type Page } from "playwright";
import { PageLoadError } from "./errors";
import { startGuard, type Guard, type GuardOptions } from "./guard";
import { recordClickListeners } from "./inventory";

export const VIEWPORT = { width: 1280, height: 800 };

export interface LoadOptions extends GuardOptions {
  /** Time allowed for the page's HTML to arrive and be parsed. */
  loadTimeoutMs?: number;
  /** Extra time for scripts and images. Pages that never go quiet are used as they are. */
  settleTimeoutMs?: number;
  /** Time allowed for everything, including the work done on the page. */
  totalTimeoutMs?: number;
  /**
   * Chromium's own sandbox, which contains a malicious page. It cannot run as root, so turn it off
   * only where the whole process is already isolated.
   */
  sandbox?: boolean;
}

/** Reads a URL the way a browser's address bar would, so "example.com" works too. */
export function parseUrl(input: string): URL {
  let address = input.trim();
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(address)) {
    const local = /^(localhost|127\.|\[::1\])/i.test(address);
    address = `${local ? "http" : "https"}://${address}`;
  }
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new PageLoadError("invalid-url", "Enter a web address, such as example.com");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new PageLoadError("invalid-url", "Only http and https URLs can be evaluated");
  }
  if (url.username || url.password) {
    throw new PageLoadError("invalid-url", "Remove the username and password from the URL");
  }
  return url;
}

/**
 * Opens a URL in a fresh browser, passes the page to `visit`, and always cleans up afterwards.
 * `visit` can go offline for good, after which nothing the page does can reach the site.
 * Throws a PageLoadError if there is no HTML page to evaluate.
 */
export async function withPage<T>(
  input: string,
  visit: (page: Page, goOffline: () => Promise<void>) => Promise<T>,
  options: LoadOptions = {},
): Promise<T> {
  const { totalTimeoutMs = 90_000, sandbox = true } = options;
  const url = parseUrl(input);
  const guard = await startGuard(options);
  let browser: Browser | undefined;
  let timer: NodeJS.Timeout | undefined;

  try {
    browser = await chromium.launch({
      chromiumSandbox: sandbox,
      proxy: { server: guard.url, bypass: "<-loopback>" }, // proxy loopback addresses too
      // WebRTC would otherwise send UDP around the proxy.
      args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
    });

    // A page stuck in a loop blocks Playwright calls that have no timeout of their own.
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new PageLoadError("timeout", "The page took too long to evaluate")),
        totalTimeoutMs,
      );
    });
    return await Promise.race([open(browser, url, guard, options).then((page) =>
        visit(page, async () => {
          // Aborting keeps the page in place when a click tries to navigate. The guard then stops
          // everything else, such as WebSockets that are already open.
          await page.context().route("**/*", (route) => route.abort("aborted"));
          guard.cut();
        }),
      ), deadline]);
  } finally {
    clearTimeout(timer);
    await browser?.close();
    await guard.close();
  }
}

async function open(browser: Browser, url: URL, guard: Guard, options: LoadOptions): Promise<Page> {
  const { loadTimeoutMs = 20_000, settleTimeoutMs = 5_000 } = options;
  const context = await browser.newContext({
    viewport: VIEWPORT,
    acceptDownloads: false,
    serviceWorkers: "block",
  });
  await context.addInitScript(recordClickListeners);
  const page = await context.newPage();

  let lastNavigation = url;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      lastNavigation = new URL(request.url());
    }
  });

  let response;
  try {
    response = await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: loadTimeoutMs });
  } catch (cause) {
    if (guard.hasBlocked(lastNavigation)) {
      throw new PageLoadError("blocked-address", "Only pages on the public internet can be evaluated", {
        cause,
      });
    }
    if (cause instanceof errors.TimeoutError) {
      throw new PageLoadError("timeout", "The page took too long to load", { cause });
    }
    if (cause instanceof Error && cause.message.includes("Download is starting")) {
      throw new PageLoadError("not-html", "The URL is a download, not a web page", { cause });
    }
    throw new PageLoadError("unreachable", "The page could not be reached", { cause });
  }

  if (response && !response.ok()) {
    throw new PageLoadError("http-error", `The site answered with an error (HTTP ${response.status()})`);
  }
  const type = response?.headers()["content-type"]?.split(";")[0]?.trim().toLowerCase();
  if (type !== "text/html" && type !== "application/xhtml+xml") {
    throw new PageLoadError("not-html", "The URL is not a web page");
  }

  await page.waitForLoadState("networkidle", { timeout: settleTimeoutMs }).catch((error: unknown) => {
    if (!(error instanceof errors.TimeoutError)) throw error;
  });
  return page;
}
