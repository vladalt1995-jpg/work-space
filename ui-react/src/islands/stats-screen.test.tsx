// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { StatsScreen, type StatsSnapshot } from "./stats-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): StatsSnapshot => ({
  project: "",
  month: "2026-11",
  projects: ["Склад"],
  kpis: [
    { label: "Всего кандидатов", value: "4", tone: "" },
    { label: "Вышли на смену", value: "2", tone: "pos" },
    { label: "Явка (вышли / итог)", value: "67%", tone: "" },
  ],
  weeks: [
    { label: "1 ноя", count: 1 },
    { label: "8 ноя", count: 3 },
  ],
  outcome: { hired: 2, lost: 1, open: 1, refused: 0, attendance: "67%" },
  funnel: [{ stage: "В работе", count: 1 }, { stage: "Вышел на смену", count: 2 }],
  compare: [{ label: "Склад", hired: 2, lost: 1, refused: 0, open: 1 }],
  tables: [{
    title: "По источникам",
    rows: [{ name: "Авито", total: 4, hired: 2, lost: 1, refused: 0, show: "67%", rate: 0.67 }],
  }],
  apps: "Вышедшие на смену, с приложениями: Jump — 2, Qugo — 1, оба — 1, ни одного — 0.",
  internship: [
    { label: "Событий", value: "3" },
    { label: "Конверсия в выход", value: "50%" },
  ],
  internshipChart: [
    { name: "Ожидаются", key: "scheduled", value: 1 },
    { name: "Присутствовали", key: "attended", value: 2 },
  ],
});

describe("stripe statistics screen", () => {
  it("shows the same counts and keeps filters on the existing state", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceStatsSnapshot: () => StatsSnapshot;
      workSpaceStatsAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceStatsSnapshot = sample;
    host.workSpaceStatsAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<StatsScreen />); });
    expect(root.textContent).toContain("Всего кандидатов");
    expect(root.textContent).toContain("67%");
    expect(root.textContent).toContain("Авито");
    expect(root.textContent).toContain("Воронка обработки");
    expect(root.textContent).toContain("Сравнение складов");
    expect(root.textContent).toContain("Стажировки · по дате назначения");
    expect(root.textContent).toContain("Jump — 2");
    const select = root.querySelector("#xp") as HTMLSelectElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      setter?.call(select, "Склад");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(calls).toContainEqual({ action: "project", payload: { project: "Склад" } });
    root.remove();
  });

  it("stays off the classic statistics page until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceStatsSnapshot: () => StatsSnapshot };
    host.workSpaceStatsSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<StatsScreen />} />); });
    expect(classic.textContent).not.toContain("Воронка обработки");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<StatsScreen />} />); });
    expect(stripe.textContent).toContain("Воронка обработки");
    expect(stripe.textContent).toContain("Авито");
    classic.remove();
    stripe.remove();
  });
});
