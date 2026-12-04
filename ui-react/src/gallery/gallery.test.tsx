// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { REACT_ISLAND_ID } from "../island/mount";
import { Gallery } from "./gallery";

function renderGallery(): HTMLElement {
  const island = document.createElement("div");
  island.id = REACT_ISLAND_ID;
  document.body.append(island);
  act(() => {
    createRoot(island).render(<Gallery />);
  });
  return island;
}

describe("design gallery", () => {
  it("shows the system and keeps theme changes on the island", () => {
    document.documentElement.dataset.pal = "amber";
    const island = renderGallery();
    expect(island.textContent).toContain("Дизайн-система");
    expect(island.querySelector(".ws-btn-primary")?.textContent).toBe("Открыть лист");
    expect(island.querySelector(".ws-tag")?.textContent).toBe("В работе");
    expect(island.querySelectorAll(".ws-table tbody tr").length).toBe(3);
    expect(island.querySelector(".ws-side")).not.toBeNull();
    expect(island.querySelector("input")).not.toBeNull();
    expect(island.textContent).not.toMatch(/1С|аванс|Установить/);

    act(() => {
      (island.querySelector("[role='tablist'] button:nth-child(2)") as HTMLButtonElement).click();
    });
    expect(island.dataset.theme).toBe("paper");
    expect(island.style.getPropertyValue("--desk")).not.toBe("");
    expect(document.documentElement.dataset.pal).toBe("amber");
    expect(document.documentElement.style.cssText).toBe("");
  });
});
