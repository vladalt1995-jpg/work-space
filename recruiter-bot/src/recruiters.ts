import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { isName, isStart } from "./greeting.js";

export const ASK_NAME = "Напишите имя или ник. Оно сохранится за вашим Telegram и будет видно у кандидата.";

export type RecruiterRecord = { name: string; username: string };
export type RecruiterState = { recruiters: Record<string, RecruiterRecord>; pending: Record<string, "register" | "rename"> };
export type StoredRecruiter = { name: string; telegramId: string; username: string };
export type RecruiterTurn = { kind: "ask" | "ready" | "resume"; state: RecruiterState; text?: string; recruiter?: StoredRecruiter };

export function loadRecruiters(path: string): Record<string, RecruiterRecord> {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveRecruiters(path: string, records: Record<string, RecruiterRecord>): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(records), { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function recruiterTurn(state: RecruiterState, message: { telegramId: string; username: string; text: string }): RecruiterTurn {
  const id = String(message.telegramId || "");
  const username = normalizeUsername(message.username);
  const text = String(message.text || "").trim();
  const recruiters = { ...state.recruiters };
  const pending = { ...state.pending };
  const current = recruiters[id];

  if (isName(text)) {
    const given = clip(text.replace(/^\/name(?:@\w+)?/i, ""));
    if (!given) {
      pending[id] = current ? "rename" : "register";
      return { kind: "ask", state: { recruiters, pending }, text: ASK_NAME };
    }
    recruiters[id] = { name: given, username: username || current?.username || "" };
    delete pending[id];
    return { kind: "ready", state: { recruiters, pending }, recruiter: stored(id, recruiters[id]) };
  }

  if (pending[id]) {
    if (isStart(text)) return { kind: "ask", state: { recruiters, pending }, text: ASK_NAME };
    const given = clip(text);
    if (!given) return { kind: "ask", state: { recruiters, pending }, text: ASK_NAME };
    recruiters[id] = { name: given, username: username || current?.username || "" };
    delete pending[id];
    return { kind: "ready", state: { recruiters, pending }, recruiter: stored(id, recruiters[id]) };
  }

  if (!current) {
    pending[id] = "register";
    return { kind: "ask", state: { recruiters, pending }, text: ASK_NAME };
  }

  if (username && username !== current.username) recruiters[id] = { ...current, username };
  return { kind: "resume", state: { recruiters, pending }, recruiter: stored(id, recruiters[id]) };
}

function stored(id: string, record: RecruiterRecord): StoredRecruiter {
  return { name: record.name, telegramId: id, username: record.username };
}

function normalizeUsername(value: string): string {
  const text = String(value || "").trim().replace(/^@/, "");
  return text ? `@${text}` : "";
}

function clip(value: string): string {
  return String(value || "").split("\n")[0].trim().slice(0, 80);
}
