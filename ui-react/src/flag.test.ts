import { describe, expect, it } from "vitest";
import { REACT_FLAG, reactEnabledFrom } from "./flag";

describe("react master flag", () => {
  it("stays off unless the preference is exactly 1", () => {
    expect(REACT_FLAG).toBe("hr_react");
    expect(reactEnabledFrom(null)).toBe(false);
    expect(reactEnabledFrom({ getItem: () => null })).toBe(false);
    expect(reactEnabledFrom({ getItem: () => "0" })).toBe(false);
    expect(reactEnabledFrom({ getItem: () => "true" })).toBe(false);
    expect(reactEnabledFrom({ getItem: () => "1" })).toBe(true);
  });

  it("treats a broken preference store as off", () => {
    expect(reactEnabledFrom({ getItem: () => { throw new Error("denied"); } })).toBe(false);
  });
});
