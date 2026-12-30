import { PNG } from "pngjs";

export interface Tile {
  png: Buffer;
  /** Distance from the top of the page, in pixels. */
  top: number;
  width: number;
  height: number;
}

// Images within these limits reach the model at full size, so small text stays readable.
const PATCH = 28;
const MAX_PATCHES = 4784;
const MAX_EDGE = 2576;

/** Tallest image of this width that the model sees without shrinking it. */
export function tileHeight(width: number): number {
  return Math.min(Math.floor(MAX_PATCHES / Math.ceil(width / PATCH)) * PATCH, MAX_EDGE);
}

/** Cuts a page's screenshot into images from top to bottom. */
export function cutIntoTiles(screenshot: Buffer): Tile[] {
  const page = PNG.sync.read(screenshot);
  const step = tileHeight(page.width);
  const tiles: Tile[] = [];
  for (let top = 0; top < page.height; top += step) {
    const height = Math.min(step, page.height - top);
    const tile = new PNG({ width: page.width, height });
    PNG.bitblt(page, tile, 0, top, page.width, height, 0, 0);
    tiles.push({ png: PNG.sync.write(tile), top, width: page.width, height });
  }
  return tiles;
}
