// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { ScriptsScreen, type ScriptsSnapshot } from "./scripts-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): ScriptsSnapshot => ({
  q: "",
  project: "*",
  stage: "",
  stages: ["В работе"],
  canShare: false,
  chips: [
    { value: "*", label: "Все склады", count: 1 },
    { value: "", label: "Общие", count: 0 },
    { value: "Склад", label: "Склад", count: 1 },
  ],
  scripts: [{
    id: "sc1",
    title: "Приглашение",
    project: "Склад",
    stage: "В работе",
    stageColor: "",
    text: "Здравствуйте, [имя]!",
    pinned: true,
    photoCount: 1,
    extra: 0,
    photos: [{ id: "p1", src: "" }],
  }],
  emptyKind: "",
  library: {
    count: 1,
    size: "0,1 МБ",
    warning: "",
    unused: false,
    items: [{ id: "p1", name: "Тариф", src: "", use: "в 1" }],
  },
});

describe("stripe scripts screen", () => {
  it("shows script cards and keeps actions on the existing handlers", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceScriptsSnapshot: () => ScriptsSnapshot;
      workSpaceScriptsAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceScriptsSnapshot = sample;
    host.workSpaceScriptsAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<ScriptsScreen />); });
    expect(root.textContent).toContain("Приглашение");
    expect(root.textContent).toContain("Здравствуйте, [имя]!");
    expect(root.textContent).toContain("Фото в библиотеке");
    expect(root.querySelector("[data-file-add]")).not.toBeNull();
    const edit = [...root.querySelectorAll("button")].find((button) => button.textContent === "Изменить") as HTMLButtonElement;
    await act(async () => { edit.click(); });
    expect(calls).toContainEqual({ action: "edit", payload: { id: "sc1" } });
    const copy = [...root.querySelectorAll("button")].find((button) => button.textContent === "Копировать текст") as HTMLButtonElement;
    await act(async () => { copy.click(); });
    expect(calls).toContainEqual({ action: "copyText", payload: { id: "sc1" } });
    const pin = root.querySelector("button[title='Закрепить сверху']") as HTMLButtonElement;
    await act(async () => { pin.click(); });
    expect(calls).toContainEqual({ action: "pin", payload: { id: "sc1" } });
    root.remove();
  });

  it("stays off the classic scripts page until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceScriptsSnapshot: () => ScriptsSnapshot };
    host.workSpaceScriptsSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<ScriptsScreen />} />); });
    expect(classic.textContent).not.toContain("Новый скрипт");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<ScriptsScreen />} />); });
    expect(stripe.textContent).toContain("Новый скрипт");
    expect(stripe.textContent).toContain("Приглашение");
    classic.remove();
    stripe.remove();
  });
});
