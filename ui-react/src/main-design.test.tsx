// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DESIGN_STORAGE_KEY, SCHEME_STORAGE_KEY } from "./stripe/theme/types";

describe("shell design at start", () => {
  it("marks the document before any island is on the page", async () => {
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    localStorage.setItem(SCHEME_STORAGE_KEY, "dark");
    document.body.innerHTML = '<div id="app"></div>';
    await import("./main");
    expect(document.querySelector(".ws-ds")).toBeNull();
    expect(document.documentElement.dataset.design).toBe("stripe");
    expect(document.documentElement.dataset.scheme).toBe("dark");
  });
});
