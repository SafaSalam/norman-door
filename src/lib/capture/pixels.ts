import { PNG } from "pngjs";
import type { BoundingBox } from "../finding";

/** Smallest change in a colour channel (0 to 255) that people could notice. */
const CHANNEL_STEP = 10;
/** Fewer changed pixels than this are too few to notice. */
const MIN_PIXELS = 10;
const TILE = 16;

/** Parts of the screen, as tiles, that change by themselves and say nothing about an action. */
export type Restless = ReadonlySet<string>;

const tileKey = (x: number, y: number) => `${x},${y}`;

function* changedPixels(before: Buffer, after: Buffer): Generator<[x: number, y: number]> {
  if (before.equals(after)) return;
  const a = PNG.sync.read(before);
  const b = PNG.sync.read(after);
  const width = Math.min(a.width, b.width);
  const height = Math.min(a.height, b.height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * a.width + x) * 4;
      const j = (y * b.width + x) * 4;
      if (
        Math.abs(a.data[i]! - b.data[j]!) >= CHANNEL_STEP ||
        Math.abs(a.data[i + 1]! - b.data[j + 1]!) >= CHANNEL_STEP ||
        Math.abs(a.data[i + 2]! - b.data[j + 2]!) >= CHANNEL_STEP
      ) {
        yield [x, y];
      }
    }
  }
}

/** Finds what changes between two screenshots taken while nobody touches the page. */
export function findRestless(before: Buffer, after: Buffer): Restless {
  const tiles = new Set<string>();
  for (const [x, y] of changedPixels(before, after)) {
    const column = Math.floor(x / TILE);
    const row = Math.floor(y / TILE);
    // Movement rarely stops at a tile's edge, so include the tiles around it.
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) tiles.add(tileKey(column + dx, row + dy));
    }
  }
  return tiles;
}

/** Whether two screenshots differ enough for people to notice. */
export function looksDifferent(
  before: Buffer,
  after: Buffer,
  { restless, within }: { restless?: Restless; within?: BoundingBox } = {},
): boolean {
  let changed = 0;
  for (const [x, y] of changedPixels(before, after)) {
    if (
      within &&
      (x < within.x || y < within.y || x >= within.x + within.width || y >= within.y + within.height)
    ) {
      continue;
    }
    if (restless?.has(tileKey(Math.floor(x / TILE), Math.floor(y / TILE)))) continue;
    if (++changed >= MIN_PIXELS) return true;
  }
  return false;
}
