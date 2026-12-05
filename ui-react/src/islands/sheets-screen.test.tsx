// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { SheetsScreen, type SheetsSnapshot } from "./sheets-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): SheetsSnapshot => ({
  q: "",
  total: 2,
  shown: 2,
  projects: ["Склад"],
  recent: [{
    id: "sh1",
    name: "Подбор",
    project: "Склад",
    projectLabel: "Склад",
    url: "https://docs.google.com/spreadsheets/d/abc",
    opened: "4 дек., 09:00",
  }],
  rows: [
    {
      id: "sh1",
      name: "Подбор",
      project: "Склад",
      projectLabel: "Склад",
      url: "https://docs.google.com/spreadsheets/d/abc",
      opened: "4 дек., 09:00",
    },
    {
      id: "sh2",
      name: "Смены",
      project: "",
      projectLabel: "Без проекта",
      url: "https://docs.google.com/spreadsheets/d/def",
      opened: "",
    },
  ],
  selected: {
    id: "sh1",
    name: "Подбор",
    project: "Склад",
    projectLabel: "Склад",
    url: "https://docs.google.com/spreadsheets/d/abc",
    opened: "4 дек., 09:00",
  },
  emptyTitle: "Пока нет таблиц",
  emptyText: "Добавьте ссылку на первую Google Таблицу выше.",
});

describe("stripe sheets screen", () => {
  it("lists sheets and keeps open links on the shared tab", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceSheetsSnapshot: () => SheetsSnapshot;
      workSpaceSheetsAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceSheetsSnapshot = sample;
    host.workSpaceSheetsAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<SheetsScreen />); });
    expect(root.textContent).toContain("Подбор");
    expect(root.textContent).toContain("Недавно открытые");
    expect(root.textContent).toContain("Без проекта");
    const open = root.querySelector("a[data-sid='sh1'][target='hr_sheet']") as HTMLAnchorElement;
    const blank = root.querySelector("a[data-sid='sh1'][target='_blank']") as HTMLAnchorElement;
    expect(open.getAttribute("href")).toBe("https://docs.google.com/spreadsheets/d/abc");
    expect(blank).not.toBeNull();
    await act(async () => { open.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(calls.find((call) => call.action === "open")).toBeUndefined();
    const other = [...root.querySelectorAll("button.ds-name")].find((button) => button.textContent === "Смены") as HTMLButtonElement;
    await act(async () => { other.click(); });
    expect(calls).toContainEqual({ action: "select", payload: { id: "sh2" } });
    const save = [...root.querySelectorAll("button")].find((button) => button.textContent === "Сохранить") as HTMLButtonElement;
    const name = save.closest("form")?.querySelector("input[name='name']") as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(name, "Подбор вечер");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { save.click(); });
    expect(calls).toContainEqual({
      action: "save",
      payload: { id: "sh1", name: "Подбор вечер", project: "Склад", url: "https://docs.google.com/spreadsheets/d/abc" },
    });
    root.remove();
  });

  it("stays off the classic sheets page until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceSheetsSnapshot: () => SheetsSnapshot };
    host.workSpaceSheetsSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<SheetsScreen />} />); });
    expect(classic.textContent).not.toContain("Добавить таблицу");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<SheetsScreen />} />); });
    expect(stripe.textContent).toContain("Добавить таблицу");
    expect(stripe.textContent).toContain("Подбор");
    classic.remove();
    stripe.remove();
  });
});
