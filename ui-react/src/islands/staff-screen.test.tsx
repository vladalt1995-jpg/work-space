// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { StaffScreen, type StaffSnapshot } from "./staff-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): StaffSnapshot => ({
  q: "",
  project: "",
  status: "Работает",
  sort: { key: "name", dir: 1 },
  projects: ["Склад"],
  statuses: ["Работает", "Уволен"],
  citizens: ["РФ", "Мигрант"],
  contracts: ["Не указано", "Есть", "Нет"],
  today: "2026-12-04",
  kpis: { working: 2, rf: 1, migrants: 1, migrantsContract: 0, migrantsOpen: 1, contractRate: "50%", fired: 0 },
  missing: [{ id: "s2", name: "Мария" }],
  breakdown: [{ project: "Склад", working: 2, rf: 1, migrants: 1, withContract: 0, withoutContract: 1, rate: "0%", bar: 0 }],
  filters: [
    { key: "Работает", label: "Работает", count: 2 },
    { key: "Уволен", label: "Уволен", count: 0 },
    { key: "Все", label: "Все", count: 2 },
    { key: "Архив", label: "Архив", count: 0 },
  ],
  rows: [{
    id: "s1",
    name: "Иван",
    project: "Склад",
    position: "Комплектовщик",
    start: "2026-03-01",
    citizen: "РФ",
    contract: "Есть",
    status: "Работает",
  }],
  shown: 1,
  total: 1,
  more: 0,
  emptyTitle: "Ничего не найдено",
  emptyText: "Измените поиск.",
});

describe("stripe staff screen", () => {
  it("shows staff KPIs and sends list actions through the existing handlers", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceStaffSnapshot: () => StaffSnapshot;
      workSpaceStaffAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceStaffSnapshot = sample;
    host.workSpaceStaffAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<StaffScreen />); });
    expect(root.textContent).toContain("Работает сейчас");
    expect(root.textContent).toContain("Иван");
    expect(root.textContent).toContain("Мария");
    expect(root.textContent).toContain("50%");
    const open = root.querySelector("button.ds-name") as HTMLButtonElement;
    await act(async () => { open.click(); });
    expect(calls).toContainEqual({ action: "open", payload: { id: "s1" } });
    const status = root.querySelector("select[aria-label='Статус Иван']") as HTMLSelectElement;
    await act(async () => {
      status.value = "Уволен";
      status.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(calls).toContainEqual({ action: "field", payload: { id: "s1", field: "status", value: "Уволен" } });
    const remove = root.querySelector("button[aria-label='Удалить Иван']") as HTMLButtonElement;
    await act(async () => { remove.click(); });
    expect(calls).toContainEqual({ action: "delete", payload: { id: "s1" } });
    root.remove();
  });

  it("keeps the classic staff page until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceStaffSnapshot: () => StaffSnapshot };
    host.workSpaceStaffSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<StaffScreen />} />); });
    expect(classic.textContent).not.toContain("Добавить сотрудника");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<StaffScreen />} />); });
    expect(stripe.textContent).toContain("Добавить сотрудника");
    expect(stripe.textContent).toContain("Иван");
    classic.remove();
    stripe.remove();
  });
});
