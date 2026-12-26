import { describe, expect, it } from "vitest";
import { PRINCIPLES } from "./principles";

describe("PRINCIPLES", () => {
  it("covers Norman's seven principles, each once", () => {
    expect(PRINCIPLES.map((p) => p.id).sort()).toEqual([
      "affordances",
      "conceptual-model",
      "constraints",
      "feedback",
      "mapping",
      "signifiers",
      "visibility",
    ]);
  });
});
