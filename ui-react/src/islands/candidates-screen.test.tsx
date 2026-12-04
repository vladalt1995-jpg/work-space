// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { CandidatesScreen, type CandidatesSnapshot } from "./candidates-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): CandidatesSnapshot => ({
  kpis: { open: 1, internships: 0, hired: 0, total: 1 },
  query: "", project: "", projects: ["Склад"], view: "list", sort: { key: "date", dir: -1 },
  status: "", archive: false, archiveDays: 60,
  archiveOptions: [{ value: 60, label: "60 дней" }], archiveCount: 0, archiveTitle: "архив",
  stages: [{ name: "В работе", count: 1, color: "var(--s-work)" }, { name: "Отказ", count: 0, color: "var(--s-ref)" }],
  poolCount: 1,
  rows: [{
    id: "c1", date: "2026-12-01", name: "Анна", phone: "+79990001122", messenger: "Telegram",
    messengerContact: "@anna", project: "Склад", source: "Авито", status: "В работе",
    statuses: ["В работе", "Отказ"], citizen: "РФ", contract: "Не указано", jump: "—", qugo: "—",
    archived: false, recruiter: "Влад", hidden: false, selected: false, planExit: "", nextContact: "",
  }],
  shown: 1, total: 1, more: 0, board: [], hidden: [], savedViews: [], savedViewId: "",
  recruiters: ["Влад"], recruiter: "", selectedCount: 0, visibleIds: ["c1"],
  messengers: ["Telegram", "Max", "WhatsApp"], sources: ["Авито"],
  citizens: ["РФ", "Мигрант"], contracts: ["Есть", "Нет"],
  createStatuses: ["В работе"], today: "2026-12-04",
  emptyTitle: "Ничего не найдено", emptyText: "Измените поиск или фильтры.",
});

describe("candidates island", () => {
  it("keeps the list fields and sends status changes through the existing action", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as Window & {
      workSpaceCandidatesSnapshot?: () => CandidatesSnapshot;
      workSpaceCandidatesAct?: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceCandidatesSnapshot = sample;
    host.workSpaceCandidatesAct = (action, payload) => { calls.push({ action, payload }); };
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<CandidatesScreen />); });
    const text = root.textContent || "";
    for (const label of ["В работе", "Стажировки", "Вышли на смену", "Всего", "ФИО / метка", "Телефон", "ИНН", "СНИЛС", "Связаться (дата)", "Плановый выход", "Гражданство", "Трудовой договор", "Номер Jump", "Номер Qugo", "Поиск (имя, телефон, номер Jump / Qugo)", "Скачать CSV", "Рекрутер", "Анна", "Позвонить", "Написать"]) {
      expect(text).toContain(label);
    }
    const status = root.querySelector("select[aria-label='Статус Анна']") as HTMLSelectElement;
    await act(async () => { status.value = "Отказ"; status.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(calls).toContainEqual({ action: "setStatus", payload: { id: "c1", status: "Отказ" } });
    const open = [...root.querySelectorAll("button")].find((button) => button.textContent === "Анна");
    await act(async () => { open?.click(); });
    expect(calls).toContainEqual({ action: "open", payload: { id: "c1" } });
  });

  it("keeps the classic candidates screen until the new interface is chosen", async () => {
    const host = window as Window & { workSpaceCandidatesSnapshot?: () => CandidatesSnapshot };
    host.workSpaceCandidatesSnapshot = sample;
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<CandidatesScreen />} />); });
    expect(classic.textContent).not.toContain("Анна");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<CandidatesScreen />} />); });
    expect(stripe.textContent).toContain("Анна");
    expect(stripe.textContent).toContain("В работе");
  });
});
