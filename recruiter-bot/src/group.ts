import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { statusPhrase, type CardEvent } from "./card.js";
import { bitrixLink, normalizePhone, phonePattern, type Draft, type OpenProject } from "./parse.js";

export const DEFAULT_CHAT_TITLE = "Мегамозги Задачи";

export type ChatConfig = { title: string; chatId: number | null; synonyms: Record<string, string[]>; chatIds?: number[] };
export type GroupAuthor = { name: string; telegramId: string; username: string };
export type ParsedCandidate = Draft & { projectKnown: boolean; bitrix: string };
export type GroupParse = { kind: "ignore" } | { kind: "error"; reason: string } | { kind: "ok"; candidates: ParsedCandidate[]; reason: string };

export function defaultChatConfig(): ChatConfig {
  return { title: DEFAULT_CHAT_TITLE, chatId: null, synonyms: {} };
}

export function loadChatConfig(path: string): ChatConfig {
  try {
    return normalizeConfig(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return defaultChatConfig();
  }
}

export function saveChatConfig(path: string, config: ChatConfig): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(normalizeConfig(config)), { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function normalizeConfig(raw: unknown): ChatConfig {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const synonyms: Record<string, string[]> = {};
  if (source.synonyms && typeof source.synonyms === "object") {
    for (const [key, value] of Object.entries(source.synonyms as Record<string, unknown>)) {
      const items = Array.isArray(value) ? value.map(item => String(item || "").trim()).filter(Boolean) : [];
      if (key.trim() && items.length) synonyms[key.trim()] = items;
    }
  }
  const chatId = Number(source.chatId);
  const chatIds = Array.isArray(source.chatIds) ? source.chatIds.map(Number).filter(Number.isFinite) : [];
  return {
    chatIds,
    title: String(source.title || DEFAULT_CHAT_TITLE).trim() || DEFAULT_CHAT_TITLE,
    chatId: Number.isFinite(chatId) && source.chatId !== null && source.chatId !== undefined && source.chatId !== "" ? chatId : null,
    synonyms
  };
}

export function considerChat(config: ChatConfig, chat: { id?: number; title?: string; type?: string }): { config: ChatConfig; accept: boolean; learned: boolean } {
  const type = String(chat.type || "");
  if (type !== "group" && type !== "supergroup" && type !== "channel") return { config, accept: false, learned: false };
  if ((config.chatIds || []).includes(Number(chat.id))) return { config, accept: true, learned: false };
  if (config.chatId !== null) return { config, accept: Number(chat.id) === config.chatId, learned: false };
  const title = String(chat.title || "").trim().toLowerCase();
  if (!title || title !== config.title.trim().toLowerCase() || chat.id === undefined || chat.id === null) return { config, accept: false, learned: false };
  return { config: { ...config, chatId: Number(chat.id) }, accept: true, learned: true };
}

export function authorFrom(from: { id?: number; username?: string; first_name?: string; last_name?: string } = {}): GroupAuthor {
  const username = from.username ? `@${String(from.username).replace(/^@/, "")}` : "";
  const name = [from.first_name, from.last_name].map(item => String(item || "").trim()).filter(Boolean).join(" ") || username.replace(/^@/, "") || "Рекрутер";
  return { name, telegramId: String(from.id ?? ""), username };
}

export function parseGroupMessage(text: string, projects: OpenProject[], synonyms: Record<string, string[]> = {}): GroupParse {
  const chunks = splitChunks(String(text || ""));
  const candidates: ParsedCandidate[] = [];
  let missingName = false;
  for (const chunk of chunks) {
    if (![...chunk.matchAll(new RegExp(phonePattern, "g"))].length) continue;
    const parsed = parseChunk(chunk, projects, synonyms);
    if (!parsed.name) missingName = true;
    else candidates.push(parsed);
  }
  if (candidates.length > 1 && /(^|[^\p{L}])(оба|обе|обоих|все|всех)(?=$|[^\p{L}])/iu.test(String(text || ""))) {
    const shared = matchProject(String(text || ""), projects, synonyms);
    if (shared) for (const item of candidates) if (!item.projectId) { item.projectId = shared.id; item.projectKnown = true; }
  }
  if (!candidates.length && !missingName) return { kind: "ignore" };
  if (!candidates.length) return { kind: "error", reason: "Не нашёл имя." };
  return { kind: "ok", candidates, reason: missingName ? "Не нашёл имя." : "" };
}

export function addedLine(name: string, projectKnown: boolean): string {
  return `Добавлен: ${name || "Без имени"}, статус Новый${projectKnown ? "" : ", проект не определён"}`;
}

export function groupLine(event: CardEvent, projectKnown: boolean, askedBitrix: boolean): { text: string; askedBitrix: boolean } {
  if (!event.status || event.status === "Взять в работу") return { text: addedLine(event.name || "", projectKnown), askedBitrix };
  const phrase = statusPhrase(event, askedBitrix);
  return { text: `${event.name || "Без имени"}: ${phrase.text}`, askedBitrix: phrase.askedBitrix };
}

export function composeReply(lines: string[]): string {
  return lines.map(line => line.trim()).filter(Boolean).join("\n");
}

export function replyUnchanged(previous: string, next: string): boolean {
  return previous === next;
}

function splitChunks(text: string): string[] {
  const chunks: string[] = [];
  for (const paragraph of text.split(/\n\s*\n/).map(item => item.trim()).filter(Boolean)) {
    const lines = paragraph.split("\n").map(item => item.trim()).filter(Boolean);
    const phoneCount = [...paragraph.matchAll(new RegExp(phonePattern, "g"))].length;
    if (phoneCount <= 1) { chunks.push(paragraph); continue; }
    let current: string[] = [];
    let seen = 0;
    const flush = () => { if (current.length) chunks.push(current.join("\n")); current = []; seen = 0; };
    for (const line of lines) {
      const count = [...line.matchAll(new RegExp(phonePattern, "g"))].length;
      if (count > 1) { flush(); chunks.push(...splitLine(line)); continue; }
      if (count === 1 && seen >= 1) {
        // строка с именем следующего кандидата стоит перед его телефоном — переносим её в новый блок
        const last = current[current.length - 1];
        const carry = current.length > 1 && last && !/\d/.test(last) && /\d/.test(current[current.length - 2] || "") ? current.pop() : undefined;
        flush();
        if (carry) current.push(carry);
      }
      current.push(line);
      seen += count;
    }
    flush();
  }
  return chunks.filter(Boolean);
}

function splitLine(line: string): string[] {
  const marks = [...line.matchAll(new RegExp(phonePattern, "g"))].map(item => item.index ?? 0);
  if (marks.length <= 1) return [line];
  const parts: string[] = [];
  for (let i = 0; i < marks.length; i++) {
    const start = i === 0 ? 0 : endOfPrevious(line, marks[i]);
    const end = i + 1 < marks.length ? endOfPrevious(line, marks[i + 1]) : line.length;
    const piece = line.slice(start, end).trim();
    if (piece) parts.push(piece);
  }
  return parts;
}

function endOfPrevious(line: string, nextPhone: number): number {
  const before = line.slice(0, nextPhone);
  const name = before.match(/([A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё\-]+(?:\s+[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё\-]+){0,2})\s*$/);
  return name?.index ?? nextPhone;
}

function parseChunk(text: string, projects: OpenProject[], synonyms: Record<string, string[]>): ParsedCandidate {
  const phoneMatch = text.match(phonePattern);
  const phone = phoneMatch ? normalizePhone(phoneMatch[0]) : "";
  const hay = text.toLowerCase();
  const messenger = hasTerm(hay, "whatsapp") || hasTerm(hay, "ва") || /ватсап|ватцап|вотсап/i.test(text) ? "WhatsApp" : hasTerm(hay, "max") || /макс/i.test(text) ? "Max" : hasTerm(hay, "тг") || hasTerm(hay, "tg") || /telegram|телеграм|телега/i.test(text) ? "Telegram" : "";
  const contact = text.match(/@[A-Za-z0-9_]{3,}/)?.[0] || "";
  const country = countryOf(text);
  const citizen = labeled(text, "гражданство") || country.name || (/мигрант/i.test(text) ? "Мигрант" : hasTerm(hay, "рф") || /росси/i.test(text) ? "РФ" : "");
  const age = text.match(/возраст\s*[:\-]?\s*(\d{1,3})|(?:^|[^\d])(\d{2})\s*лет/i);
  const project = matchProject(text, projects, synonyms);
  const multiLine = text.trim().includes("\n");
  const skip = project ? [project.name] : [];
  const blocked = blockedWords(projects, synonyms);
  const raw = phoneMatch?.[0] || "";
  const name = takeName(labeled(text, "фио"), blocked) || takeName(labeled(text, "имя"), blocked) || (multiLine ? nameLine(text, raw, skip, blocked) : "") || nameBeforePhone(text, raw, blocked) || nameLine(text, raw, skip, blocked) || (multiLine ? looseName(text, raw, blocked) : "");
  const bitrix = bitrixLink(text);
  const alts = project ? [...(synonyms[project.name] || []), ...(synonyms[project.id] || [])] : [];
  return {
    name, phone, messenger, messengerContact: contact, projectId: project?.id || "", citizen,
    age: age?.[1] || age?.[2] || "",
    comment: commentOf(text, [phoneMatch?.[0] || "", name, bitrix, project?.name || "", ...alts, country.line, project && !hay.includes(project.name.toLowerCase()) ? projectLine(text, project.name) : ""]),
    projectKnown: Boolean(project), bitrix
  };
}

function matchProject(text: string, projects: OpenProject[], synonyms: Record<string, string[]>): OpenProject | undefined {
  const hay = text.toLowerCase();
  const flat = compact(hay);
  return projects.find(project => hay.includes(project.name.toLowerCase()) || (compact(project.name).length >= 4 && flat.includes(compact(project.name))) || (synonyms[project.name] || synonyms[project.id] || []).some(item => item && hasTerm(hay, item.toLowerCase())));
}

function hasTerm(hay: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, "iu").test(hay);
}

function labeled(text: string, label: string): string {
  const match = text.match(new RegExp(`${label}\\s*[:\\-]?\\s*([^\\n,]{2,60})`, "i"));
  return match?.[1]?.trim() || "";
}

const STOP_WORDS = /^(жена|муж|брат|сестра|сын|дочь|друг|подруга|отец|мать|мама|папа|оба|обе|обоих|все|всех|на|в|во|и|с|со|из|по|за|к|ко|от|до|для|не|ни|да|нет|он|она|они|его|ее|её|их|это|тот|там|тут|уже|еще|ещё|бы|же|ли|а|но|или|номер|номере|номеру|связи|работа|работе|работу|работы|склад|складе|склал|грузчик|грузчиком|комплектовщик|кладовщик|водитель|завтра|сегодня|вчера|понедельник|вторник|среда|среду|четверг|пятница|пятницу|суббота|субботу|воскресенье|патент|патен|паспорт|кандидат|кандидаты|кандидата|лет|год|года|рф|мигрант|россия|чечня|дагестан|телефон|тел|фио|имя|возраст|проект|комментарий|гражданство|мессенджер|ва|вц|ватсап|вотсап|ватцап|whatsapp|wa|тг|tg|telegram|телеграм|телега|телеграмм|max|макс|рц|мвм)$/i;
// глаголы и прилагательные — не имя («перезвоните», «нуждается», «любимая»)
const NOT_NAME_TAIL = /(ть|ться|тся|ите|йте|ешь|ишь|ала|ила|ела|яла|али|или|ели|ыми|ими)$/i;
const ADJ_TAIL = /(ый|ая|ое|ые|ой|ого|ому|ую)$/;

export function blockedWords(projects: OpenProject[], synonyms: Record<string, string[]> = {}): Set<string> {
  const out = new Set<string>();
  const add = (value: string) => { for (const word of String(value || "").toLowerCase().replace(/ё/g, "е").split(/[^\p{L}]+/u)) if (word.length >= 2) out.add(word); };
  for (const project of projects) add(project.name);
  for (const [key, list] of Object.entries(synonyms)) { add(key); for (const item of list) add(item); }
  return out;
}

// Слово имени: принимается в любом регистре, возвращается с заглавной буквы.
export function nameWord(word: string, blocked: Set<string> = new Set()): string {
  const clean = String(word || "").replace(/^[«"'(]+|[»"'),.;:!?]+$/g, "");
  if (!/^[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё\-]{1,}$/.test(clean)) return "";
  const low = clean.toLowerCase();
  if (STOP_WORDS.test(low) || blocked.has(low.replace(/ё/g, "е")) || COUNTRIES.some(([re]) => re.test(low))) return "";
  if (NOT_NAME_TAIL.test(low)) return "";
  if (clean === low && ADJ_TAIL.test(low)) return "";
  return low.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join("-");
}

function takeName(value: string, blocked: Set<string> = new Set()): string {
  const words = String(value || "").trim().split(/\s+/).map(word => nameWord(word, blocked)).filter(Boolean);
  return words.slice(0, 3).join(" ");
}

function nameBeforePhone(text: string, rawPhone: string, blocked: Set<string> = new Set()): string {
  if (!rawPhone) return "";
  const at = text.indexOf(rawPhone);
  const tokens = text.slice(Math.max(0, at - 80), at).split(/[^A-Za-zА-Яа-яЁё\-]+/).filter(Boolean);
  const words: string[] = [];
  for (let i = tokens.length - 1; i >= 0 && words.length < 3; i--) {
    const word = nameWord(tokens[i], blocked);
    if (!word) break;
    words.unshift(word);
  }
  return words.join(" ");
}

function looseName(text: string, rawPhone: string, blocked: Set<string> = new Set()): string {
  const line = text.split("\n").map(item => item.trim()).find(item => item && !item.includes(rawPhone || "___") && !/\d/.test(item));
  if (!line) return "";
  const words: string[] = [];
  for (const word of line.split(/\s+/)) {
    const ok = nameWord(word, blocked);
    if (!ok) break;
    words.push(ok);
    if (words.length === 3) break;
  }
  return words.join(" ");
}

function nameLine(text: string, rawPhone: string, skip: string[] = [], blocked: Set<string> = new Set()): string {
  const lines = text.split("\n").map(item => item.trim());
  // сначала строки с заглавными буквами, затем ФИО целиком в нижнем регистре
  for (const capitalOnly of [true, false]) {
    for (const line of lines) {
      if (!line || line.includes(rawPhone || "___") || line.startsWith("@")) continue;
      if (skip.some(item => item && line.toLowerCase() === item.toLowerCase())) continue;
      const tokens = line.split(/\s+/).filter(Boolean);
      if (tokens.length > 3) continue;
      if (capitalOnly && !tokens.every(token => /^[«"'(]*[A-ZА-ЯЁ]/.test(token))) continue;
      const words = tokens.map(token => nameWord(token, blocked));
      if (words.every(Boolean)) return words.join(" ");
    }
  }
  return "";
}

function commentOf(text: string, known: string[]): string {
  let left = text;
  for (const part of known) if (part) left = left.split(part).join(" ");
  left = left.replace(/https:\/\/\S+/gi, " ");
  left = left.replace(new RegExp(phonePattern, "gi"), " ");
  left = left.replace(/\d{1,3}\s*(лет|год[а]?)(?=$|[^\p{L}])/giu, " ").replace(/(^|[^\p{L}])(рф|мигрант)(?=$|[^\p{L}])/giu, " ");
  left = left.replace(/\b(телефон|фио|имя|мессенджер|гражданство|возраст|проект|комментарий|тг|tg|telegram|телеграм|телега|whatsapp|ватсап|вотсап|max|макс|рф|мигрант|\d{1,3}\s*лет)\b/gi, " ");
  return left.replace(/\s+/g, " ").trim();
}

const COUNTRIES: Array<[RegExp, string]> = [
  [/таджик/i, "Таджикистан"], [/узбек/i, "Узбекистан"], [/кыргыз|киргиз/i, "Киргизия"], [/казах/i, "Казахстан"],
  [/армян|армени/i, "Армения"], [/азербайдж/i, "Азербайджан"], [/беларус|белорус/i, "Беларусь"], [/молдав|молдов/i, "Молдова"],
  [/украин/i, "Украина"], [/туркмен/i, "Туркменистан"], [/грузи[яиен]/i, "Грузия"]
];

function countryOf(text: string): { name: string; line: string } {
  for (const line of text.split("\n").map(item => item.trim()).filter(Boolean)) {
    const hit = COUNTRIES.find(([re]) => re.test(line));
    if (hit) return { name: hit[1], line: line.split(/\s+/).length <= 3 ? line : "" };
  }
  return { name: "", line: "" };
}

function compact(value: string): string {
  return String(value || "").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
}

function projectLine(text: string, projectName: string): string {
  const key = compact(projectName);
  const line = text.split("\n").map(item => item.trim()).find(item => compact(item) === key);
  return line || "";
}
