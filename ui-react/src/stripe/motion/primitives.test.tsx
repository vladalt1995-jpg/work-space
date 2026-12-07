// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { riseStagger } from "./primitives";

describe("list cascade", () => {
  it("keeps the 30 ms step for short lists and never stretches a long one past 120 ms", () => {
    expect(riseStagger(1, true)).toBe(0);
    expect(riseStagger(3, true)).toBeCloseTo(0.03);
    expect(riseStagger(5, true)).toBeCloseTo(0.03);
    for (const count of [6, 12, 50, 500]) {
      const step = riseStagger(count, true);
      expect(step).toBeLessThan(0.03);
      expect(step * (count - 1)).toBeCloseTo(0.12);
    }
  });

  it("has no cascade when motion is off", () => {
    expect(riseStagger(50, false)).toBe(0);
  });
});
