// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AcceptedGrids, type AcceptedSnapshot } from "./accepted-grids";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("accepted 1C grids", () => {
  it("shows accepted rows and does not edit the advance", async () => {
    window.eval(readFileSync(join(appRoot, "Resources/onec-grid.js"), "utf8"));
    const api = (globalThis as { OnecGrid?: { editAdvance: () => void; accept: () => void } }).OnecGrid;
    if (!api) throw new Error("OnecGrid missing");
    api.editAdvance = () => { throw new Error("edit"); };
    api.accept = () => { throw new Error("accept"); };
    const snapshot: AcceptedSnapshot = {
      month: "2026-11",
      grids: [{
        id: "grid-a",
        project: "Склад",
        period: "10.11.2026-16.11.2026",
        acceptedAt: "2026-11-13T12:00:00Z",
        rows: [{ id: "row-1", fio: "Сидоров Сидор", project: "Склад", period: "10.11.2026-16.11.2026", advance: 1500.5, phone: "+79990001122" }],
      }],
    };
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createRoot(host).render(<AcceptedGrids read={() => snapshot} />);
    });
    expect(host.textContent).toContain("Принятые сетки");
    expect(host.textContent).toContain("Склад");
    expect(host.textContent).toContain("не меняется");
    expect(host.querySelector("[data-onec-advance]")).toBeNull();
    expect(host.querySelector("#onec-paste")).toBeNull();
    const open = [...host.querySelectorAll("button")].find((button) => button.textContent === "Открыть");
    await act(async () => {
      open?.click();
    });
    expect(host.textContent).toContain("Только просмотр");
    expect(host.querySelectorAll("input[data-onec-advance]").length).toBe(0);
    expect(snapshot.grids[0]?.rows?.[0]?.advance).toBe(1500.5);
  });
});
