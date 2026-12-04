import { createServer, type IncomingMessage } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { cardText, type CardEvent } from "./card.js";
import { GREETING, isStart, missingLabels, serviceText } from "./greeting.js";
import { bitrixLink, parseRecruiterText, type Draft } from "./parse.js";
import { addedLine, authorFrom, composeReply, considerChat, groupLine, loadChatConfig, parseGroupMessage, replyUnchanged, saveChatConfig } from "./group.js";
import { AppUnavailable, PostQueue, drainQueue, maskPhones, type QueueDeps } from "./queue.js";
import { ASK_NAME, loadRecruiters, recruiterTurn, saveRecruiters, type RecruiterState, type StoredRecruiter } from "./recruiters.js";

const support = join(homedir(), "Library", "Application Support", "Work Space 1.0");
const token = (process.env.TELEGRAM_BOT_TOKEN || readOptional(join(support, "telegram-recruiter.token"))).trim();
const localToken = (process.env.RECRUITER_LOCAL_TOKEN || readOptional(join(support, "recruiter-local.token"))).trim();
const localPort = (process.env.RECRUITER_LOCAL_PORT || readOptional(join(support, "recruiter-local.port")) || "8791").trim();
const cardsPath = join(support, "recruiter-bot-cards.json");
const usersPath = join(support, "recruiter-bot-users.json");
const chatPath = join(support, "recruiter-chat.json");
const queuePath = join(support, "recruiter-pending.json");
const queue = new PostQueue(queuePath);
if (!token) {
  console.error("Нужен токен BotFather в TELEGRAM_BOT_TOKEN или в файле telegram-recruiter.token. Токен в отчёт не выводится.");
  process.exit(1);
}
if (!localToken) {
  console.error("Нет локального токена приложения. Сначала запустите сборку Work Space с приёмом рекрутера.");
  process.exit(1);
}

type CardRef = { chatId: number; messageId: number; askedBitrix: boolean; profile: Partial<CardEvent>; lastText?: string; groupReply?: boolean; projectKnown?: boolean };
const cards = new Map<string, CardRef>(Object.entries(readJSON(cardsPath)));
const drafts = new Map<number, Draft>();
const serviceMessages = new Map<number, number>();
const chatRecruiter = new Map<number, StoredRecruiter>();
let recruiters: RecruiterState = { recruiters: loadRecruiters(usersPath), pending: {} };

function readOptional(path: string): string {
  try { return readFileSync(path, "utf8"); } catch { return ""; }
}
function readJSON(path: string): Record<string, CardRef> {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return {}; }
}
function saveCards(): void {
  mkdirSync(support, { recursive: true });
  writeFileSync(cardsPath, JSON.stringify(Object.fromEntries(cards)));
}

async function telegram(method: string, body: Record<string, unknown>): Promise<any> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = await response.json();
  if (!payload.ok) {
    // Telegram rejects an edit with identical content; that is not an error for us.
    if (method.startsWith("editMessage") && /message is not modified/i.test(payload.description || "")) return payload;
    throw new Error(payload.description || method);
  }
  return payload.result;
}

// Порт и токен перечитываются на каждый запрос: приложение могло перезапуститься.
async function appRequest(method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; body: any }> {
  const port = (process.env.RECRUITER_LOCAL_PORT || readOptional(join(support, "recruiter-local.port")) || localPort).trim();
  const auth = (process.env.RECRUITER_LOCAL_TOKEN || readOptional(join(support, "recruiter-local.token")) || localToken).trim();
  let response: Response;
  try {
    response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { Authorization: `Bearer ${auth}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw new AppUnavailable("app api unreachable");
  }
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, body: payload };
}
async function appGet(path: string): Promise<any> {
  const { status, body } = await appRequest("GET", path);
  if (status < 200 || status >= 300) throw new Error(body.error || "Приложение не приняло запрос");
  return body;
}
async function appPost(path: string, body: unknown): Promise<any> {
  const reply = await appRequest("POST", path, body);
  if (reply.status < 200 || reply.status >= 300) throw new Error(reply.body.error || "Приложение не приняло запрос");
  return reply.body;
}

async function projects(): Promise<Array<{ id: string; name: string }>> {
  const body = await appGet("/projects");
  return Array.isArray(body.projects) ? body.projects : [];
}

async function showService(chatId: number, text: string, open: Array<{ id: string; name: string }>): Promise<void> {
  const reply_markup = { inline_keyboard: open.map(item => [{ text: item.name, callback_data: `p:${item.id}` }]) };
  const existing = serviceMessages.get(chatId);
  if (existing) {
    await telegram("editMessageText", { chat_id: chatId, message_id: existing, text, reply_markup });
    return;
  }
  const sent = await telegram("sendMessage", { chat_id: chatId, text, reply_markup });
  serviceMessages.set(chatId, sent.message_id);
}

async function sendCard(chatId: number, event: CardEvent, asked = false): Promise<void> {
  const card = cardText(event, asked);
  const sent = await telegram("sendMessage", { chat_id: chatId, text: card.text });
  cards.set(event.id, { chatId, messageId: sent.message_id, askedBitrix: card.askedBitrix, profile: event, lastText: card.text });
  saveCards();
}

async function editCard(event: CardEvent): Promise<void> {
  const current = cards.get(event.id);
  if (!current) return;
  const merged = { ...(current.profile || {}), ...event, name: event.name || current.profile?.name, project: event.project || current.profile?.project };
  current.profile = merged;
  const text = current.groupReply ? groupReplyText(current.chatId, current.messageId) : cardText(merged, current.askedBitrix).text;
  if (!current.groupReply) current.askedBitrix = cardText(merged, current.askedBitrix).askedBitrix;
  if (replyUnchanged(current.lastText || "", text)) { saveCards(); return; }
  if (GROUP_SILENT && current.groupReply) { saveCards(); return; }
  if (current.groupReply) {
    for (const card of cards.values()) if (card.groupReply && card.chatId === current.chatId && card.messageId === current.messageId) card.lastText = text;
  } else current.lastText = text;
  saveCards();
  await telegram("editMessageText", { chat_id: current.chatId, message_id: current.messageId, text });
}

function groupReplyText(chatId: number, messageId: number): string {
  const lines: string[] = [];
  for (const card of cards.values()) {
    if (!card.groupReply || card.chatId !== chatId || card.messageId !== messageId) continue;
    const event = { id: card.profile.id || "", name: card.profile.name || "", status: card.profile.status || "Взять в работу", project: card.profile.project || "", ...card.profile } as CardEvent;
    const line = groupLine(event, card.projectKnown !== false, card.askedBitrix);
    card.askedBitrix = line.askedBitrix;
    lines.push(line.text);
  }
  return composeReply(lines);
}

async function submit(chatId: number, draft: Draft): Promise<void> {
  const recruiter = chatRecruiter.get(chatId);
  const created = await appPost("/intake", {
    name: draft.name,
    phone: draft.phone,
    messenger: draft.messenger,
    messengerContact: draft.messengerContact,
    project: draft.projectId,
    citizen: draft.citizen,
    age: draft.age,
    comment: draft.comment,
    recruiter: recruiter ? { name: recruiter.name, telegramId: recruiter.telegramId, username: recruiter.username } : undefined
  });
  drafts.delete(chatId);
  const event = {
    id: created.id, name: created.name || draft.name, project: "", status: "Взять в работу",
    messenger: draft.messenger, citizen: draft.citizen, age: draft.age, comment: draft.comment
  };
  if (cards.has(created.id)) await editCard(event);
  else await sendCard(chatId, event);
}

function rememberRecruiter(chatId: number, from: { id?: number; username?: string }, text: string): "ask" | "ready" | "resume" {
  const turn = recruiterTurn(recruiters, { telegramId: String(from.id ?? chatId), username: from.username || "", text });
  recruiters = turn.state;
  saveRecruiters(usersPath, recruiters.recruiters);
  if (turn.recruiter) chatRecruiter.set(chatId, turn.recruiter);
  if (turn.kind === "ask") return "ask";
  return turn.kind;
}

async function onText(chatId: number, text: string, from: { id?: number; username?: string } = {}): Promise<void> {
  const gate = rememberRecruiter(chatId, from, text);
  if (gate === "ask") {
    await showService(chatId, ASK_NAME, []);
    return;
  }
  const open = await projects();
  if (gate === "ready") {
    drafts.delete(chatId);
    await showService(chatId, GREETING, open);
    return;
  }
  if (isStart(text) || !drafts.has(chatId) && !parseRecruiterText(text, open).name && !parseRecruiterText(text, open).phone) {
    drafts.delete(chatId);
    await showService(chatId, GREETING, open);
    return;
  }
  const link = bitrixLink(text);
  if (link) {
    const pending = [...cards.entries()].find(([, card]) => card.chatId === chatId && card.askedBitrix);
    if (pending) {
      await appPost("/bitrix", { id: pending[0], url: link });
      return;
    }
  }
  const previous = drafts.get(chatId) || parseRecruiterText("", open);
  const next = parseRecruiterText(text, open);
  const draft: Draft = {
    name: next.name || previous.name,
    phone: next.phone || previous.phone,
    messenger: next.messenger || previous.messenger,
    messengerContact: next.messengerContact || previous.messengerContact,
    projectId: next.projectId || previous.projectId,
    citizen: next.citizen || previous.citizen,
    age: next.age || previous.age,
    comment: next.comment || previous.comment
  };
  drafts.set(chatId, draft);
  const missing = missingLabels(draft);
  if (missing.length || !draft.projectId) {
    await showService(chatId, serviceText(missing), open);
    return;
  }
  await submit(chatId, draft);
}

async function onCallback(id: string, chatId: number, data: string, from: { id?: number; username?: string } = {}): Promise<void> {
  await telegram("answerCallbackQuery", { callback_query_id: id });
  if (rememberRecruiter(chatId, from, "") === "ask") {
    await showService(chatId, ASK_NAME, []);
    return;
  }
  const projectId = data.startsWith("p:") ? data.slice(2) : "";
  const draft = drafts.get(chatId);
  if (!draft || !projectId) return;
  draft.projectId = projectId;
  if (!draft.name || !draft.phone) {
    await showService(chatId, serviceText(missingLabels(draft)), await projects());
    return;
  }
  await submit(chatId, draft);
}

const statusServer = createServer(async (request, response) => {
  if (request.headers.authorization !== `Bearer ${localToken}`) {
    response.writeHead(401).end();
    return;
  }
  const payload = await readBody(request);
  for (const event of payload.events || []) {
    if (event && typeof event.id === "string" && typeof event.status === "string") await editCard(event as CardEvent).catch(() => {});
  }
  response.writeHead(200).end("{}");
});
statusServer.listen(8792, "127.0.0.1");

async function readBody(request: IncomingMessage): Promise<{ events?: CardEvent[] }> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function onGroup(message: { message_id?: number; text?: string; author_signature?: string; is_automatic_forward?: boolean; sender_chat?: { id?: number; title?: string }; from?: { id?: number; is_bot?: boolean; username?: string; first_name?: string; last_name?: string }; chat?: { id?: number; title?: string; type?: string } }): Promise<void> {
  if (message.from?.is_bot || !String(message.text || "").trim() || message.chat?.id === undefined || message.message_id === undefined) return;
  const loaded = loadChatConfig(chatPath);
  if (GROUP_SILENT && message.is_automatic_forward) return; // пост уже разобран из channel_post
  const viaComments = Boolean(message.is_automatic_forward) && loaded.chatId !== null && Number(message.sender_chat?.id) === loaded.chatId;
  const decision = viaComments ? { config: loaded, accept: true, learned: false } : considerChat(loaded, message.chat);
  console.log(new Date().toISOString(), "group msg", JSON.stringify({ id: message.chat.id, type: message.chat.type, title: message.chat.title, accept: decision.accept, learned: decision.learned }));
  if (!decision.accept) return;
  if (decision.learned) saveChatConfig(chatPath, decision.config);
  const open = await projects();
  const parsed = parseGroupMessage(message.text || "", open, decision.config.synonyms);
  if (parsed.kind === "ignore") return;
  const chatId = message.chat.id;
  if (parsed.kind === "error") {
    if (GROUP_SILENT) { console.log(new Date().toISOString(), "group parse error (silent)", chatId); return; }
    await telegram("sendMessage", { chat_id: chatId, text: parsed.reason, reply_to_message_id: message.message_id });
    return;
  }
  const author = message.from && !message.is_automatic_forward && !message.sender_chat ? authorFrom(message.from) : { name: message.author_signature || message.sender_chat?.title || "Рекрутер", telegramId: "", username: "" };
  const lines: string[] = [];
  const made: Array<{ id: string; event: CardEvent; projectKnown: boolean }> = [];
  for (const candidate of parsed.candidates) {
    try {
      const created = await appPost("/intake", {
        name: candidate.name, phone: candidate.phone, messenger: candidate.messenger, messengerContact: candidate.messengerContact,
        project: candidate.projectId, citizen: candidate.citizen, age: candidate.age, comment: candidate.comment, recruiter: author
      });
      if (candidate.bitrix) await appPost("/bitrix", { id: created.id, url: candidate.bitrix }).catch(() => {});
      const event: CardEvent = { id: created.id, name: created.name || candidate.name, project: "", status: "Взять в работу", messenger: candidate.messenger, citizen: candidate.citizen, age: candidate.age, comment: candidate.comment };
      lines.push(addedLine(event.name, candidate.projectKnown));
      made.push({ id: created.id, event, projectKnown: candidate.projectKnown });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      lines.push(/проект/i.test(reason) || !candidate.projectKnown ? "проект не определён" : reason.replace(/\+?\d[\d\s\-()]{8,}\d/g, "").trim() || "Не удалось добавить.");
    }
  }
  if (parsed.reason) lines.push(parsed.reason);
  const reply = composeReply(lines);
  if (GROUP_SILENT) { console.log(new Date().toISOString(), "group parsed (silent)", JSON.stringify({ chat: chatId, added: made.length, total: parsed.candidates.length })); return; }
  if (!reply) return;
  const sent = await telegram("sendMessage", { chat_id: chatId, text: reply, reply_to_message_id: message.message_id });
  for (const item of made) cards.set(item.id, { chatId, messageId: sent.message_id, askedBitrix: false, profile: item.event, lastText: reply, groupReply: true, projectKnown: item.projectKnown });
  if (made.length) saveCards();
}

// Пока бот молчит в группах/канале: только разбирает кандидатов в приложение.
const GROUP_SILENT = true;

function log(...items: unknown[]): void {
  console.log(new Date().toISOString(), ...items.map(item => maskPhones(item)));
}

// --- Очередь постов: сначала на диск, потом в приложение ---
const queueDeps: QueueDeps = {
  async projects() {
    const reply = await appRequest("GET", "/projects");
    if (reply.status !== 200) throw new AppUnavailable(`projects ${reply.status}`);
    return Array.isArray(reply.body.projects) ? reply.body.projects : [];
  },
  intake: body => appRequest("POST", "/intake", body),
  bitrix: (id, url) => appRequest("POST", "/bitrix", { id, url }),
  synonyms: () => loadChatConfig(chatPath).synonyms,
  log
};
let draining: Promise<void> | null = null;
let appDown: boolean | null = null;
function drain(reason: string): Promise<void> {
  if (draining) return draining;
  draining = (async () => {
    if (!queue.state.pending.length) return;
    const result = await drainQueue(queue, queueDeps);
    if (result.appDown && appDown !== true) log("queue: app API unavailable, waiting", JSON.stringify({ waiting: result.waiting }));
    if (!result.appDown && appDown === true) log("queue: app API is back");
    appDown = result.appDown;
    if (result.processed || reason === "start") log("queue drained", JSON.stringify({ reason, processed: result.processed, waiting: result.waiting }));
  })().catch(error => log("queue drain error", error instanceof Error ? error.message : error)).finally(() => { draining = null; });
  return draining;
}

type IncomingPost = { message_id?: number; text?: string; caption?: string; date?: number; author_signature?: string; is_automatic_forward?: boolean; sender_chat?: { id?: number; title?: string }; from?: { id?: number; is_bot?: boolean; username?: string; first_name?: string; last_name?: string }; chat?: { id?: number; title?: string; type?: string } };
function enqueuePost(message: IncomingPost, edited: boolean): void {
  const text = String(message.text || message.caption || "");
  if (message.from?.is_bot || message.is_automatic_forward || !text.trim() || message.chat?.id === undefined || message.message_id === undefined) return;
  const loaded = loadChatConfig(chatPath);
  const decision = considerChat(loaded, message.chat);
  if (!decision.accept) return;
  if (decision.learned) saveChatConfig(chatPath, decision.config);
  const author = message.from && !message.sender_chat ? authorFrom(message.from) : { name: message.author_signature || message.sender_chat?.title || message.chat.title || "Рекрутер", telegramId: "", username: "" };
  const result = queue.enqueue({ chatId: message.chat.id, messageId: message.message_id, text, author_signature: message.author_signature, author, date: message.date }, edited);
  log("post", edited ? "edited" : "new", `${message.chat.id}:${message.message_id}`, result, JSON.stringify({ pending: queue.state.pending.length }));
  if (result !== "duplicate") void drain("new post");
}

let offset = 0;
async function poll(): Promise<void> {
  const updates = await telegram("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "edited_message", "channel_post", "edited_channel_post", "callback_query", "my_chat_member"] });
  for (const update of updates) {
    const post = update.channel_post || update.edited_channel_post;
    const message = update.message;
    const kind = message?.chat?.type;
    // Пост сначала ложится в очередь на диск (синхронно), только потом сдвигается offset.
    if (GROUP_SILENT && post) enqueuePost(post, Boolean(update.edited_channel_post));
    if (GROUP_SILENT && message && (kind === "group" || kind === "supergroup")) enqueuePost(message, false);
    if (GROUP_SILENT && update.edited_message && ["group", "supergroup"].includes(update.edited_message.chat?.type)) enqueuePost(update.edited_message, true);
    offset = update.update_id + 1;
    if (!GROUP_SILENT && message && (kind === "group" || kind === "supergroup")) await onGroup(message).catch(error => console.error(new Date().toISOString(), "group error", error instanceof Error ? maskPhones(error.message) : error));
    if (update.my_chat_member) console.log(new Date().toISOString(), "membership", JSON.stringify({ id: update.my_chat_member.chat?.id, title: update.my_chat_member.chat?.title, status: update.my_chat_member.new_chat_member?.status }));
    else if (message?.text && !(GROUP_SILENT && (kind === "group" || kind === "supergroup"))) await onText(message.chat.id, message.text, message.from || {}).catch(async error => showService(message.chat.id, serviceText([], error.message), await projects().catch(() => [])));
    const callbackChat = update.callback_query?.message?.chat?.type;
    if (update.callback_query?.data && callbackChat !== "group" && callbackChat !== "supergroup") await onCallback(update.callback_query.id, update.callback_query.message.chat.id, update.callback_query.data, update.callback_query.from || {}).catch(() => {});
  }
}
async function loop(): Promise<void> {
  for (;;) {
    try { await poll(); } catch { await new Promise(resolve => setTimeout(resolve, 2000)); }
  }
}

async function apiReady(): Promise<boolean> {
  try { return (await appRequest("GET", "/projects")).status === 200; } catch { return false; }
}
// Перед стартом polling ждём API приложения (до 5 минут). Неподтверждённые обновления Telegram хранит 24 часа,
// а после старта посты всё равно сначала ложатся в очередь на диск, так что ничего не теряется.
async function start(): Promise<void> {
  log("bot start", JSON.stringify({ pending: queue.state.pending.length, processed: Object.keys(queue.state.processed).length, silent: GROUP_SILENT }));
  const deadline = Date.now() + 5 * 60 * 1000;
  let announced = false;
  while (!(await apiReady()) && Date.now() < deadline) {
    if (!announced) { log("waiting for Work Space API..."); announced = true; }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  log(await apiReady() ? "Work Space API ready" : "Work Space API still down, polling anyway (posts go to queue)");
  await drain("start");
  setInterval(() => { void drain("timer"); }, 30000);
  void loop();
}
void start();
