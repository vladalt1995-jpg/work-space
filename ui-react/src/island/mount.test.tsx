// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { placeGalleryHost, placeGridsHost, placeUpdateHost } from "./mount";

describe("island hosts", () => {
  it("does not invent settings or payroll sections", () => {
    document.body.innerHTML = "<main></main>";
    expect(placeUpdateHost(document)).toBeNull();
    expect(placeGalleryHost(document)).toBeNull();
    expect(placeGridsHost(document)).toBeNull();
  });

  it("puts updates first and does not mount the removed payout grids", () => {
    document.body.innerHTML = '<div class="settings-grid"></div><section class="card"></section>';
    const update = placeUpdateHost(document);
    const gallery = placeGalleryHost(document);
    expect(update?.parentElement?.firstElementChild).toBe(update);
    expect(gallery?.previousElementSibling).toBe(update);
    expect(placeGridsHost(document)).toBeNull();
    expect(placeUpdateHost(document)).toBeNull();
  });
});