import { describe, expect, it } from "vitest";
import { contrastRatio, looksSame } from "./color";

describe("contrastRatio", () => {
  it("matches known WCAG values in either order", () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21);
    expect(contrastRatio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21);
    expect(contrastRatio([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2);
    expect(contrastRatio([10, 20, 30], [10, 20, 30])).toBe(1);
  });
});

describe("looksSame", () => {
  it("allows small differences only", () => {
    expect(looksSame([34, 34, 34], [51, 51, 51])).toBe(true);
    expect(looksSame([34, 34, 34], [0, 0, 238])).toBe(false);
  });
});
