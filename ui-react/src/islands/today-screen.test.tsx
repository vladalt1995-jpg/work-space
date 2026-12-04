// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { TodayScreen } from "./today-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

describe("today and card", () => {
  it("moves a stage only through the existing action and hides long numbers", async () => {
    const ops: string[] = [];
    const acts: string[] = [];
    const host = window as unknown as Window & {
      workSpaceTodaySnapshot: () => unknown;
      workSpaceCardSnapshot: (id: string) => unknown;
      workSpaceTodayOps: (id: string, action: string) => void;
      workSpaceTodayAct: (id: string, action: string) => void;
      workSpaceReactCard: string;
    };
    host.workSpaceReactCard = "";
    host.workSpaceTodaySnapshot = () => ({
      calls: [
        { id: "c1", name: "Анна", project: "Склад", phone: "+79990001122", status: "В работе", hint: "Следующий шаг: связаться и взять в работу", forward: true, k: 1, when: "" },
        { id: "c2", name: "Борис", project: "Склад", phone: "", status: "Отказ", hint: "Отказ зафиксирован", forward: false, k: 1, when: "" },
      ],
      exits: [],
      stale: [], mig: [], gaps: [], funnel: [{ status: "В работе", count: 1 }],
      kpis: { calls: 2, exitsToday: 0, exitsLate: 0, mig: 0, open: 1, new14: 0 },
      tasks: { total: 0, rows: [] }, internships: [], internshipMore: 0,
    });
    host.workSpaceCardSnapshot = (id: string) => id === "c2"
      ? { id: "c2", name: "Борис", project: "", status: "Отказ", phone: "", hint: "Отказ зафиксирован", forward: [], chronology: [], tasks: [] }
      : { id: "c1", name: "Анна", project: "Склад", status: "В работе", phone: "+79990001122", recruiter: "Влад @vlad", hint: "Следующий шаг: связаться и взять в работу", forward: ["contacted"], chronology: [{ at: "2026-03-02", text: "ИНН … изменён" }], tasks: [] };
    host.workSpaceTodayOps = (id, action) => { ops.push(id + ":" + action); };
    host.workSpaceTodayAct = (id, action) => { acts.push(id + ":" + action); };
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<TodayScreen />); });
    expect(root.textContent).toContain("Позвонить и связаться");
    expect(root.textContent).toContain("Анна");
    expect(root.querySelector(".ws-chart")).not.toBeNull();
    expect(root.textContent).toContain("Воронка сейчас");
    const contacted = [...root.querySelectorAll("button")].find((button) => button.textContent === "Связались");
    await act(async () => { contacted?.click(); });
    expect(ops).toEqual(["c1:contacted"]);
    const open = [...root.querySelectorAll("button")].find((button) => button.textContent === "Анна");
    await act(async () => { open?.click(); });
    expect(root.textContent).toContain("ИНН … изменён");
    expect(root.textContent).toContain("Рекрутер: Влад @vlad");
    expect(root.textContent).not.toContain("770123456789");
    expect(root.textContent).toContain("Связались");
    await act(async () => { ([...root.querySelectorAll("button")].find((button) => button.textContent === "К сегодня") as HTMLButtonElement).click(); });
    const borisButtons = [...root.querySelectorAll(".titem")].find((row) => row.textContent?.includes("Борис"));
    expect(borisButtons?.textContent).not.toContain("Связались");
    await act(async () => { ([...root.querySelectorAll("button")].find((button) => button.textContent === "Борис") as HTMLButtonElement).click(); });
    expect([...root.querySelectorAll("button")].some((button) => button.textContent === "Связались")).toBe(false);
    expect(acts).toEqual([]);
  });

  it("keeps today classic until the new interface is chosen", async () => {
    (window as Window & { workSpaceReactCard?: string }).workSpaceReactCard = "";
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<TodayScreen />} />); });
    expect(classic.textContent).not.toContain("Позвонить и связаться");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<TodayScreen />} />); });
    expect(stripe.textContent).toContain("Позвонить и связаться");
    expect(stripe.textContent).toContain("Кандидаты в работе");
    expect(stripe.textContent).toContain("Новые за 14 дней");
    expect(stripe.textContent).toContain("Воронка сейчас");
  });
});
