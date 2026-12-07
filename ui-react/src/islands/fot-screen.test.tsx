// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { FotScreen, type FotScreenSnapshot } from "./fot-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): FotScreenSnapshot => ({
  month: "2026-03",
  choices: [{ value: "", label: "Все месяцы" }, { value: "2026-03", label: "Март 2026" }],
  count: 1, total: 1000, all: 1,
  rows: [{ project: "Склад", from: "2026-03-02", to: "2026-03-08", fact: 1000 }],
  staff: [{ id: "s1", name: "Иван", project: "Склад", status: "Работает" }],
  estimate: 4000, fact: 1000, covered: 7, monthDays: 31, pipeline: 0,
  rule: "end", chartRange: "f", chartMode: "period", projects: ["Склад"],
  kpis: { title: "Март 2026 · ФОТ", totalLabel: "1 000 ₽", periods: 1, coveredLabel: "7 из 31", averageLabel: "143 ₽" },
  scope: { records: 1, periods: 1, totalLabel: "1 000,00 ₽", shown: 1, all: 1, active: true, monthLabel: "Март 2026", project: "", hidden: false },
  periods: [{
    key: "1. 2–8 мар (7 дн.)",
    label: "2–8 мар",
    days: 7,
    sumLabel: "1 000 ₽",
    change: "",
    open: true,
    rows: [{ id: "fot-a", project: "Склад", fact: 1000 }],
  }],
  shares: [{ project: "Склад", fact: 1000, factLabel: "1 000 ₽", share: "100%" }],
  chart: { points: [{ label: "02.03", fact: 1000, hint: "2–8 мар" }], recent: "", fromStart: "", startLabel: "" },
  entry: { month: "2026-03", from: "2026-03-01", to: "2026-03-31", months: [{ value: "2026-03", label: "Март 2026" }] },
});

describe("stripe payroll screen", () => {
  it("shows periods and amounts and sends edits through the existing actions", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceFotSnapshot: () => FotScreenSnapshot;
      workSpaceFotAct: (action: string, payload?: Record<string, unknown>) => void;
      workSpaceFotDescribe: () => string;
    };
    host.workSpaceFotSnapshot = sample;
    host.workSpaceFotDescribe = () => "Период: 1–31 мар · 31 дн.";
    host.workSpaceFotAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<FotScreen />); });
    expect(root.textContent).toContain("1 000 ₽");
    expect(root.textContent).toContain("Склад");
    expect(root.textContent).toContain("Оценка в базу не записывается");
    const project = root.querySelector("input[list='fot-projects']") as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(project, "Склад");
      project.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const add = [...root.querySelectorAll("button")].find((button) => button.textContent === "Добавить") as HTMLButtonElement;
    await act(async () => { add.click(); });
    expect(calls[0]?.action).toBe("add");
    expect(calls[0]?.payload).toMatchObject({ project: "Склад", from: "2026-03-01", to: "2026-03-31" });
    const remove = root.querySelector("button[aria-label='Удалить Склад']") as HTMLButtonElement;
    await act(async () => { remove.click(); });
    expect(calls).toContainEqual({ action: "delete", payload: { id: "fot-a" } });
    root.remove();
  });

  it("saves an amount only when it was edited", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceFotSnapshot: () => FotScreenSnapshot;
      workSpaceFotAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceFotSnapshot = sample;
    host.workSpaceFotAct = (action, payload) => calls.push({ action, payload });
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<FotScreen />); });
    const amount = root.querySelector("input[aria-label='ФОТ Склад']") as HTMLInputElement;
    expect(amount.value).toBe("1000");
    await act(async () => { amount.focus(); amount.blur(); });
    expect(calls).toEqual([]);
    await act(async () => {
      amount.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(amount, "1250");
      amount.blur();
    });
    expect(calls).toEqual([{ action: "fact", payload: { id: "fot-a", fact: "1250" } }]);
    root.remove();
  });

  it("keeps the classic payroll card until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceFotSnapshot: () => FotScreenSnapshot };
    host.workSpaceFotSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<FotScreen />} />); });
    expect(classic.textContent).not.toContain("Внести ФОТ за период");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<FotScreen />} />); });
    expect(stripe.textContent).toContain("Внести ФОТ за период");
    expect(stripe.textContent).toContain("1 000 ₽");
  });
});
