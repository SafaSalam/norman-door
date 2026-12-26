import type { Page } from "playwright";
import { takeInventory, type Inventory } from "./inventory";
import { withPage, type LoadOptions } from "./load";

export interface Screenshot {
  png: Buffer;
  /** Size in CSS pixels, which match the pixels of the image. */
  width: number;
  height: number;
  /** True if the page was larger than the limit and the image was cut short. */
  truncated: boolean;
}

export interface Capture extends Inventory {
  /** Address of the page after redirects. */
  url: string;
  title: string;
  screenshot: Screenshot;
}

/** Keeps endless pages from producing huge images. */
export const MAX_SCREENSHOT = { width: 2560, height: 10_000 };

async function takeScreenshot(page: Page): Promise<Screenshot> {
  const full = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  const width = Math.min(full.width, MAX_SCREENSHOT.width);
  const height = Math.min(full.height, MAX_SCREENSHOT.height);
  return {
    png: await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height } }),
    width,
    height,
    truncated: width < full.width || height < full.height,
  };
}

/** Records what a loaded page looks like and what can be interacted with. */
export async function captureOpenPage(page: Page): Promise<Capture> {
  const { controls, controlsTruncated } = await takeInventory(page);
  return {
    url: page.url(),
    title: await page.title(),
    screenshot: await takeScreenshot(page),
    controls,
    controlsTruncated,
  };
}

/** Loads a URL and captures it. */
export function capturePage(url: string, options?: LoadOptions): Promise<Capture> {
  return withPage(url, captureOpenPage, options);
}
