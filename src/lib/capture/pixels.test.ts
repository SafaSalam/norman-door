import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { findRestless, looksDifferent } from "./pixels";

/** A white 100 by 100 image with a grey square on it. */
function image(x = 0, y = 0, size = 0, shade = 0): Buffer {
  const png = new PNG({ width: 100, height: 100 });
  png.data.fill(255);
  for (let row = y; row < y + size; row++) {
    for (let column = x; column < x + size; column++) {
      png.data.fill(shade, (row * 100 + column) * 4, (row * 100 + column) * 4 + 3);
    }
  }
  return PNG.sync.write(png);
}

describe("looksDifferent", () => {
  it("notices a visible change", () => {
    expect(looksDifferent(image(), image(10, 10, 5))).toBe(true);
    expect(looksDifferent(image(), image(10, 10, 20, 240))).toBe(true);
  });

  it("ignores changes too small or too faint to see", () => {
    expect(looksDifferent(image(), image())).toBe(false);
    expect(looksDifferent(image(), image(10, 10, 3))).toBe(false);
    expect(looksDifferent(image(), image(10, 10, 20, 250))).toBe(false);
  });

  it("can look at one area only", () => {
    const within = { x: 0, y: 0, width: 30, height: 30 };
    expect(looksDifferent(image(), image(10, 10, 5), { within })).toBe(true);
    expect(looksDifferent(image(), image(60, 60, 5), { within })).toBe(false);
  });

  it("ignores areas that change by themselves", () => {
    const restless = findRestless(image(), image(10, 10, 5));
    expect(looksDifferent(image(), image(12, 12, 8), { restless })).toBe(false);
    expect(looksDifferent(image(), image(70, 70, 8), { restless })).toBe(true);
  });
});
