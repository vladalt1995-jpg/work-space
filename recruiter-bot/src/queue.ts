import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { normalizePhone, type OpenProject } from "./parse.js";
import { parseGroupMessage, type GroupAuthor, type ParsedCandidate } from "./group.js";

// Пост канала/группы, ожидающий разбора в Work Space. Хранится на диске до успешной обработки.
export type PendingPost = {
  key: string; chatId: number; messageId: number; text: string; author_signature?: string; author?: GroupAuthor;
  date?: number; edited?: boolean; queuedAt: string; attempts: number; done: string[];
};
export type QueueState = { version: 1; pending: PendingPost[]; processed: Record<string, { at: string; done: string[] }> };
export type IntakeReply = { status: number; body: any };
export type QueueDeps = {
  projects(): Promise<OpenProject[]>;
  intake(body: Record<string, unknown>): Promise<IntakeReply>;
  bitrix?(id: string, url: string): Promise<unknown>;
  synonyms(): Record<string, string[]>;
  log(...items: unknown[]): void;
};
export type ProcessResult = { outcome: "done" | "retry"; added: number; rejected: number };

export const MAX_PROCESSED = 5000;
export const MAX_SERVER_ERRORS = 20;

// Ошибка «приложение недоступно»: пост остаётся в очереди.
export class AppUnavailable extends Error {}

export function maskPhones(value: unknown): string {
  return String(value ?? "").replace(/\+?\d[\d\s\-()]{8,}\d/g, "[phone]");
}

export function postKey(chatId: number, messageId: number): string {
  return `${chatId}:${messageId}`;
}

export function candidateKey(candidate: Pick<ParsedCandidate, "phone" | "name">): string {
  const digits = normalizePhone(candidate.phone).replace(/\D/g, "").slice(-10);
  return digits.length >= 7 ? `p:${digits}` : `n:${String(candidate.name || "").toLowerCase()}`;
}

export class PostQueue {
  state: QueueState;
  constructor(private path: string) {
    this.state = PostQueue.read(path);
  }
  static read(path: string): QueueState {
    try {
      const raw = JSON.parse(readFileSync(path, "utf8"));
      return {
        version: 1,
        pending: Array.isArray(raw.pending) ? raw.pending.filter((item: any) => item && typeof item.key === "string") : [],
        processed: raw.processed && typeof raw.processed === "object" ? raw.processed : {}
      };
    } catch {
      return { version: 1, pending: [], processed: {} };
    }
  }
  save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.path);
  }
  // Возвращает true, если пост поставлен в очередь (или обновлён). Сохраняет файл синхронно,
  // поэтому offset getUpdates подтверждается только после записи на диск.
  enqueue(post: { chatId: number; messageId: number; text: string; author_signature?: string; author?: GroupAuthor; date?: number }, edited = false): "queued" | "updated" | "duplicate" {
    const key = postKey(post.chatId, post.messageId);
    const existing = this.state.pending.find(item => item.key === key);
    if (existing) {
      if (!edited || existing.text === post.text) return "duplicate";
      existing.text = post.text; existing.edited = true; existing.attempts = 0;
      this.save();
      return "updated";
    }
    const processed = this.state.processed[key];
    if (processed && !edited) return "duplicate";
    this.state.pending.push({ key, ...post, edited, queuedAt: new Date().toISOString(), attempts: 0, done: processed ? [...processed.done] : [] });
    this.save();
    return "queued";
  }
  complete(post: PendingPost): void {
    this.state.pending = this.state.pending.filter(item => item.key !== post.key);
    this.state.processed[post.key] = { at: new Date().toISOString(), done: post.done };
    const keys = Object.keys(this.state.processed);
    if (keys.length > MAX_PROCESSED) {
      keys.sort((a, b) => String(this.state.processed[a].at).localeCompare(String(this.state.processed[b].at)));
      for (const old of keys.slice(0, keys.length - MAX_PROCESSED)) delete this.state.processed[old];
    }
    this.save();
  }
}

// Разбирает один пост. Бросает AppUnavailable, если приложение не отвечает (пост остаётся в очереди).
export async function processPost(queue: PostQueue, post: PendingPost, deps: QueueDeps): Promise<ProcessResult> {
  const open = await deps.projects();
  const parsed = parseGroupMessage(post.text, open, deps.synonyms());
  if (parsed.kind !== "ok") {
    deps.log("queue post", post.key, parsed.kind === "ignore" ? "no candidates" : "parse error");
    queue.complete(post);
    return { outcome: "done", added: 0, rejected: 0 };
  }
  const author = post.author || { name: post.author_signature || "Мегамозги Задачи 💗", telegramId: "", username: "" };
  let added = 0;
  let rejected = 0;
  for (const candidate of parsed.candidates) {
    const key = candidateKey(candidate);
    if (post.done.includes(key)) continue;
    const reply = await deps.intake({
      name: candidate.name, phone: candidate.phone, messenger: candidate.messenger, messengerContact: candidate.messengerContact,
      project: candidate.projectId, citizen: candidate.citizen, age: candidate.age, comment: candidate.comment, recruiter: author
    });
    if (reply.status === 200 && reply.body?.ok !== false) {
      post.done.push(key);
      queue.save(); // фиксируем сразу: рестарт посреди поста не продублирует кандидата
      added++;
      deps.log("queue added", post.key, JSON.stringify({ name: reply.body?.name || candidate.name, restored: Boolean(reply.body?.restored), projectKnown: candidate.projectKnown }));
      if (candidate.bitrix && deps.bitrix && reply.body?.id) await deps.bitrix(reply.body.id, candidate.bitrix).catch(() => {});
      continue;
    }
    if (reply.status === 401 || reply.status >= 500) {
      post.attempts = (post.attempts || 0) + 1;
      if (reply.status >= 500 && post.attempts >= MAX_SERVER_ERRORS) {
        deps.log("queue gave up", post.key, reply.status, maskPhones(reply.body?.error));
        queue.complete(post);
        return { outcome: "done", added, rejected: rejected + 1 };
      }
      queue.save();
      throw new AppUnavailable(`intake ${reply.status}`);
    }
    // 4xx: осмысленный отказ приложения («Выберите открытый проект», «Нужен телефон») — не ретраим
    rejected++;
    deps.log("queue rejected", post.key, reply.status, maskPhones(reply.body?.error), JSON.stringify({ name: candidate.name }));
  }
  queue.complete(post);
  return { outcome: "done", added, rejected };
}

// Разбирает всю очередь по порядку. Останавливается, если приложение недоступно.
export async function drainQueue(queue: PostQueue, deps: QueueDeps): Promise<{ processed: number; waiting: number; appDown: boolean }> {
  let processed = 0;
  for (const post of [...queue.state.pending]) {
    try {
      await processPost(queue, post, deps);
      processed++;
    } catch (error) {
      if (error instanceof AppUnavailable) return { processed, waiting: queue.state.pending.length, appDown: true };
      post.attempts = (post.attempts || 0) + 1;
      deps.log("queue error", post.key, post.attempts, maskPhones(error instanceof Error ? error.message : error));
      if (post.attempts >= MAX_SERVER_ERRORS) { deps.log("queue gave up", post.key); queue.complete(post); continue; }
      queue.save();
    }
  }
  return { processed, waiting: queue.state.pending.length, appDown: false };
}
