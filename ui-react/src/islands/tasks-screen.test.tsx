// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { TasksScreen, type TasksSnapshot } from "./tasks-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): TasksSnapshot => ({
  q: "",
  project: "",
  filter: "active",
  page: 0,
  pages: 1,
  total: 2,
  from: 1,
  to: 2,
  reset: false,
  projects: ["Склад"],
  filters: [
    { key: "active", label: "Активные", count: 2 },
    { key: "overdue", label: "Просрочены", count: 1 },
    { key: "today", label: "Сегодня", count: 0 },
  ],
  rows: [
    {
      id: "t1",
      title: "Позвонить Ивану",
      done: false,
      checkDisabled: false,
      canDelay: true,
      deleteLabel: "×",
      personKind: "candidate",
      personId: "c1",
      personName: "Иван",
      project: "Склад",
      whenLabel: "4 дек. 2026 г., 09:00",
      completed: "",
      dueChip: "Просрочено",
      dueTone: "danger",
      stateChip: "",
      stateTone: "neutral",
    },
    {
      id: "t2",
      title: "Собрать комплект",
      done: false,
      checkDisabled: true,
      canDelay: false,
      deleteLabel: "Отклонить",
      personKind: "staff",
      personId: "s1",
      personName: "Мария",
      project: "Склад",
      whenLabel: "04.12.2026, 09:00:00",
      completed: "",
      dueChip: "Ожидает комплекта",
      dueTone: "warning",
      stateChip: "Ожидает подтверждения комплекта",
      stateTone: "warning",
    },
  ],
});

describe("stripe tasks screen", () => {
  it("shows the dense list and keeps row actions on the existing buttons", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceTasksSnapshot: () => TasksSnapshot;
      workSpaceTasksAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceTasksSnapshot = sample;
    host.workSpaceTasksAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<TasksScreen />); });
    expect(root.textContent).toContain("Позвонить Ивану");
    expect(root.textContent).toContain("Просрочено");
    expect(root.textContent).toContain("Показаны 1–2 из 2");
    expect(root.textContent).toContain("Активные");
    const delay = root.querySelector("button[data-taskdelay='t1']");
    const edit = root.querySelector("button[data-edit-task='t1']");
    const person = root.querySelector("button[data-native-cand='c1']");
    const remove = root.querySelector("button[data-taskdelete='t1']") as HTMLButtonElement;
    const dismiss = root.querySelector("button[data-taskdelete='t2']") as HTMLButtonElement;
    const box = root.querySelector("input[data-taskdone='t2']") as HTMLInputElement;
    expect(delay).not.toBeNull();
    expect(edit).not.toBeNull();
    expect(person).not.toBeNull();
    expect(remove.getAttribute("aria-label")).toBe("Удалить задачу: Позвонить Ивану");
    expect(dismiss.textContent).toBe("Отклонить");
    expect(box.disabled).toBe(true);
    expect(root.querySelector("button[data-taskdelay='t2']")).toBeNull();
    await act(async () => { delay?.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(calls).toEqual([]);
    const overdue = [...root.querySelectorAll("button")].find((button) => button.textContent?.includes("Просрочены")) as HTMLButtonElement;
    await act(async () => { overdue.click(); });
    expect(calls).toContainEqual({ action: "filter", payload: { filter: "overdue" } });
    const search = root.querySelector("#task-search") as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(search, "Иван");
      search.dispatchEvent(new Event("input", { bubbles: true }));
      search.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(calls).toContainEqual({ action: "query", payload: { q: "Иван" } });
    root.remove();
  });

  it("stays off the classic tasks page until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceTasksSnapshot: () => TasksSnapshot };
    host.workSpaceTasksSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<TasksScreen />} />); });
    expect(classic.textContent).not.toContain("Добавить задачу");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<TasksScreen />} />); });
    expect(stripe.textContent).toContain("Добавить задачу");
    expect(stripe.textContent).toContain("Позвонить Ивану");
    classic.remove();
    stripe.remove();
  });

  it("shows the new state of a task when the screen refreshes in place", async () => {
    const host = window as unknown as Window & { workSpaceTasksSnapshot: () => TasksSnapshot };
    let done = false;
    host.workSpaceTasksSnapshot = () => {
      const snapshot = sample();
      snapshot.rows[0] = { ...snapshot.rows[0], done, dueChip: done ? "Выполнено" : "Просрочено" };
      return snapshot;
    };
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<TasksScreen />); });
    const box = () => root.querySelector("input[data-taskdone='t1']") as HTMLInputElement;
    const other = root.querySelector("input[data-taskdone='t2']");
    expect(box().checked).toBe(false);
    // Closed from somewhere else (an automatic contract task, another window): no click on this box.
    done = true;
    await act(async () => { window.dispatchEvent(new CustomEvent("work-space-screen")); });
    expect(box().checked).toBe(true);
    expect(root.querySelector("input[data-taskdone='t2']")).toBe(other);
    done = false;
    await act(async () => { window.dispatchEvent(new CustomEvent("work-space-screen")); });
    expect(box().checked).toBe(false);
    root.remove();
  });
});
