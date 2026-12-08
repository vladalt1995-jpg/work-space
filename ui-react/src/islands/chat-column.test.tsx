// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ChatColumn } from "./chat-column";
import { StripeChat } from "../stripe/screens";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("messenger column", () => {
  it("does not draw stage, project, or task for Telegram, MAX, or WhatsApp", async () => {
    const services = [
      { key: "telegram", title: "Telegram" },
      { key: "max", title: "MAX" },
      { key: "whatsapp", title: "WhatsApp" },
    ];
    const host = document.createElement("div");
    document.body.append(host);
    (window as Window & { workSpaceChatColumn?: (id: string, kind: string) => unknown }).workSpaceChatColumn = () => ({
      stage: "Сбор документов",
      project: "Склад",
      task: "Паспорт",
      phone: "should-not-render",
      services: services.map((service) => ({ ...service, linked: true, stale: false })),
    });
    await act(async () => {
      createRoot(host).render(<ChatColumn person="person-1" kind="candidate" />);
    });
    const text = host.textContent || "";
    expect(text).not.toContain("Этап");
    expect(text).not.toContain("Проект");
    expect(text).not.toContain("Задача");
    expect(text).not.toContain("Колонка у чата");
    expect(text).not.toContain("Сбор документов");
    expect(text).not.toContain("should-not-render");
    for (const service of services) {
      expect(text).toContain(service.title);
      expect(host.querySelector(`[data-chat-edit='${service.key}']`)).not.toBeNull();
    }
    const shell = readFileSync(join(appRoot, "Sources/main.swift"), "utf8");
    const chats = readFileSync(join(appRoot, "Resources/chats.js"), "utf8");
    expect(shell).not.toContain("portalContext");
    expect(shell).not.toContain("MessengerContext");
    expect(chats).not.toContain("stage:ctx.stage");
    expect(chats).toContain("nativeBridge('openMessenger',{index:ChatLinks.services[key].index,url})");
    host.remove();
  });

  it("offers «Отвязать» in the stripe card for a linked or stale chat and sends the existing command", async () => {
    const calls: string[][] = [];
    const page = window as Window & {
      workSpaceChatColumn?: (id: string, kind: string) => unknown;
      workSpaceChatCommand?: (id: string, kind: string, key: string, command: string) => void;
    };
    page.workSpaceChatColumn = () => ({ services: [
      { key: "telegram", title: "Telegram", linked: true, stale: false },
      { key: "max", title: "MAX", linked: false, stale: true },
      { key: "whatsapp", title: "WhatsApp", linked: false, stale: false },
    ] });
    page.workSpaceChatCommand = (...args) => { calls.push(args); };
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => { createRoot(host).render(<StripeChat person="person-1" kind="staff" />); });
    const rows = [...host.querySelectorAll("tbody tr")];
    const unlink = (row: Element) => [...row.querySelectorAll("button")].find((button) => button.textContent === "Отвязать");
    expect(rows.length).toBe(3);
    expect(unlink(rows[0])).toBeDefined();
    expect(unlink(rows[1])).toBeDefined();
    expect(unlink(rows[2])).toBeUndefined();
    await act(async () => { unlink(rows[0])?.click(); });
    expect(calls).toEqual([["person-1", "staff", "telegram", "remove"]]);
    const chats = readFileSync(join(appRoot, "Resources/chats.js"), "utf8");
    expect(chats).toContain("else if(command==='remove'){if(!confirm('Убрать связь с '");
    host.remove();
  });
});
