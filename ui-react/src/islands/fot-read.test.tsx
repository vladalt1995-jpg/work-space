// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FotRead } from "./fot-read";

describe("read-only payroll", () => {
  it("shows month, composition, estimate, print and CSV without writing", async () => {
    const calls: string[] = [];
    const before = 1400;
    const host = window as unknown as Window & {
      workSpaceFotSnapshot: () => unknown;
      workSpaceFotMonth: (ym: string) => void;
      workSpaceFotDownload: (kind: string) => void;
    };
    host.workSpaceFotSnapshot = () => ({
      month: "2026-02",
      choices: [{ value: "", label: "Все месяцы" }, { value: "2026-02", label: "Февраль 2026" }],
      count: 1, total: before, all: 1,
      rows: [{ project: "Склад", from: "2026-02-01", to: "2026-02-14", fact: before }],
      staff: [{ id: "s1", name: "Иван", project: "Склад", status: "Работает" }],
      estimate: 2800, fact: before, covered: 14, monthDays: 28, pipeline: 1,
    });
    host.workSpaceFotMonth = (ym) => calls.push("month:" + ym);
    host.workSpaceFotDownload = (kind) => calls.push("file:" + kind);
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<FotRead />); });
    expect(root.textContent).toContain("Состав");
    expect(root.textContent).toContain("Склад");
    expect(root.textContent).toContain("Оценка в базу не записывается");
    expect(root.querySelector("input")).toBeNull();
    expect(root.textContent).not.toMatch(/Принять|Добавить|Вставить/);
    await act(async () => { root.querySelector("select")?.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { ([...root.querySelectorAll("button")].find((button) => button.textContent === "Скачать CSV") as HTMLButtonElement).click(); });
    await act(async () => { ([...root.querySelectorAll("button")].find((button) => button.textContent === "Страница для печати") as HTMLButtonElement).click(); });
    expect(calls).toEqual(["month:2026-02", "file:csv", "file:print"]);
    expect(before).toBe(1400);
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fot-read.tsx"), "utf8");
    expect(source).not.toMatch(/editAdvance|onec-accept|S\.fot\.push/);
    root.remove();
  });

  it("hides and restores composition without changing amounts, and remembers the choice", async () => {
    const saved: boolean[] = [];
    let stored = true;
    window.webkit = {
      messageHandlers: {
        platform: {
          postMessage: (body: { action?: string; visible?: boolean }) => {
            if (body.action === "fotComposition" && typeof body.visible === "boolean") {
              stored = body.visible;
              saved.push(body.visible);
            }
            return Promise.resolve({ visible: stored });
          },
        },
      },
    };
    const host = window as unknown as Window & { workSpaceFotSnapshot: () => unknown };
    const fact = 1400;
    host.workSpaceFotSnapshot = () => ({
      month: "2026-02",
      choices: [{ value: "2026-02", label: "Февраль 2026" }],
      count: 1, total: fact, all: 1,
      rows: [{ project: "Склад", from: "2026-02-01", to: "2026-02-14", fact }],
      staff: [{ id: "s1", name: "Иван", project: "Склад", status: "Работает" }],
      estimate: 2800, fact, covered: 14, monthDays: 28, pipeline: 1,
    });
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<FotRead />); });
    expect(root.textContent).toContain("Склад");
    expect(root.textContent).toContain("Сотрудники");
    const toggle = () => [...root.querySelectorAll("button")].find((button) => button.textContent === "Скрыть" || button.textContent === "Показать") as HTMLButtonElement;
    await act(async () => { toggle().click(); });
    expect(root.textContent).toContain("Состав");
    expect(root.textContent).not.toContain("Склад");
    expect(root.textContent).not.toContain("Сотрудники");
    expect(root.textContent).not.toContain("внесённый ФОТ проекта");
    expect(saved).toEqual([false]);
    await act(async () => { toggle().click(); });
    expect(root.textContent).toContain("Склад");
    expect(root.textContent).toContain("Иван");
    expect(saved).toEqual([false, true]);
    expect(fact).toBe(1400);
    root.remove();
  });
});
