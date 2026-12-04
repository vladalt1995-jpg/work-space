import assert from "node:assert/strict";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cardText } from "./card.js";
import { GREETING, isStart, serviceText } from "./greeting.js";
import { addedLine, authorFrom, composeReply, considerChat, defaultChatConfig, groupLine, loadChatConfig, parseGroupMessage, replyUnchanged, saveChatConfig } from "./group.js";
import { bitrixLink, parseRecruiterText } from "./parse.js";
import { AppUnavailable, PostQueue, candidateKey, drainQueue, maskPhones, type QueueDeps } from "./queue.js";
import { ASK_NAME, loadRecruiters, recruiterTurn, saveRecruiters, type RecruiterState } from "./recruiters.js";

const projects = [{ id: "p1", name: "Склад" }];
assert.equal(GREETING, `Привет! Я бот Work Space.

Отправь данные кандидата — он сразу появится в системе.

Формат:
ФИО
Телефон
Мессенджер
Проект (выбери из списка)
Гражданство
Возраст
Комментарий

После отправки ты увидишь карточку. Статус будет обновляться автоматически.`);
assert.equal(isStart("/start"), true);
assert.equal(serviceText(["имя", "телефон"]).startsWith(GREETING), true);
const ordered = parseRecruiterText("ФИО: Анна Иванова\nТелефон: +7 999 000-11-22\nМессенджер: Telegram @anna\nГражданство: РФ\nВозраст: 25 лет\nКомментарий: Готова выйти", projects);
assert.equal(ordered.name, "Анна Иванова");
assert.equal(ordered.phone, "+79990001122");
assert.equal(ordered.messenger, "Telegram");
assert.equal(ordered.citizen, "РФ");
assert.equal(ordered.age, "25");
assert.equal(ordered.comment.includes("Готова выйти"), true);
assert.equal(ordered.comment.includes("+7999"), false);
const shuffled = parseRecruiterText("25 лет, мигрант, Max\n+7 999 000-11-22\nАнна\nможет завтра", projects);
assert.equal(shuffled.name, "Анна");
assert.equal(shuffled.messenger, "Max");
assert.equal(shuffled.citizen, "Мигрант");
assert.equal(shuffled.age, "25");

const base = { id: "c1", name: "Анна", project: "Склад", status: "Взять в работу", messenger: "Telegram", citizen: "РФ", age: "25", comment: "Готова выйти" };
const fresh = cardText(base, false).text;
assert.match(fresh, /Новый/);
assert.match(fresh, /Мессенджер: Telegram/);
assert.match(fresh, /Гражданство: РФ/);
assert.match(fresh, /Возраст: 25/);
assert.equal(fresh.includes("+7999"), false);
assert.match(cardText({ ...base, status: "В работе", at: "2026-11-29T10:15:00" }, false).text, /Взят в работу/);
assert.equal(cardText({ ...base, status: "Недозвон" }, false).text.includes("НДЗ"), true);
const internship = cardText({ ...base, status: "Стажировка", internshipDate: "2026-12-01" }, false);
assert.match(internship.text, /Стажировка · выход 01\.12\.2026/);
assert.match(internship.text, /Bitrix/);
assert.equal(internship.askedBitrix, true);
assert.equal(cardText({ ...base, status: "Стажировка", internshipDate: "2026-12-01" }, true).text.includes("Пришлите"), false);
assert.match(cardText({ ...base, status: "Заселение", settlementDate: "2026-12-05" }, false).text, /Заселение · 05\.12\.2026/);
assert.match(cardText({ ...base, status: "Отказ", reason: "нашёл другую работу" }, false).text, /Отказ · нашёл другую работу/);
assert.match(cardText({ ...base, status: "Вышел на смену" }, false).text, /Лид закрыт/);
assert.equal(bitrixLink("вот https://example.bitrix24.ru/crm/lead/1."), "https://example.bitrix24.ru/crm/lead/1");

let registration: RecruiterState = { recruiters: {}, pending: {} };
const asked = recruiterTurn(registration, { telegramId: "42", username: "vlad", text: "/start" });
assert.equal(asked.kind, "ask");
assert.equal(asked.text, ASK_NAME);
assert.equal(asked.state.recruiters["42"], undefined);
const named = recruiterTurn(asked.state, { telegramId: "42", username: "vlad", text: "Влад" });
assert.equal(named.kind, "ready");
assert.deepEqual(named.recruiter, { name: "Влад", telegramId: "42", username: "@vlad" });
const users = join(mkdtempSync(join(tmpdir(), "ws-recruiter-")), "recruiter-bot-users.json");
saveRecruiters(users, named.state.recruiters);
assert.equal(statSync(users).mode & 0o777, 0o600);
const stored = loadRecruiters(users);
assert.equal(JSON.stringify(stored).includes("token"), false);
const renamedRecruiter = recruiterTurn({ recruiters: stored, pending: {} }, { telegramId: "42", username: "vlad", text: "/name Владислав" });
assert.equal(renamedRecruiter.kind, "ready");
assert.equal(renamedRecruiter.state.recruiters["42"].name, "Владислав");
assert.equal(renamedRecruiter.state.recruiters["42"].username, "@vlad");
const again = recruiterTurn(renamedRecruiter.state, { telegramId: "42", username: "vlad", text: "/start" });
assert.equal(again.kind, "resume");
assert.equal(again.recruiter?.name, "Владислав");
console.log("PASS: recruiter registration stores the Telegram user and keeps the phone out of that record");
console.log("PASS: recruiter greeting, parser and card edits keep the phone out of the card");

const synonyms = { Склад: ["чехов"] };
const realistic = parseGroupMessage(`Анна Иванова
+7 999 000-11-22
тг @anna
РФ
25 лет
чехов
готова с понедельника
https://example.bitrix24.ru/crm/lead/12

Борис Петров
8 999 000-22-33
ватсап
мигрант`, projects, synonyms);
assert.equal(realistic.kind, "ok");
if (realistic.kind !== "ok") throw new Error("expected candidates");
assert.equal(realistic.candidates.length, 2);
assert.equal(realistic.candidates[0].name, "Анна Иванова");
assert.equal(realistic.candidates[0].phone, "+79990001122");
assert.equal(realistic.candidates[0].messenger, "Telegram");
assert.equal(realistic.candidates[0].messengerContact, "@anna");
assert.equal(realistic.candidates[0].citizen, "РФ");
assert.equal(realistic.candidates[0].age, "25");
assert.equal(realistic.candidates[0].projectId, "p1");
assert.equal(realistic.candidates[0].projectKnown, true);
assert.equal(realistic.candidates[0].bitrix, "https://example.bitrix24.ru/crm/lead/12");
assert.equal(realistic.candidates[0].comment.includes("готова с понедельника"), true);
assert.equal(realistic.candidates[0].comment.includes("+7999"), false);
assert.equal(realistic.candidates[1].name, "Борис Петров");
assert.equal(realistic.candidates[1].messenger, "WhatsApp");
assert.equal(realistic.candidates[1].citizen, "Мигрант");
assert.equal(realistic.candidates[1].projectKnown, false);
assert.equal(parseGroupMessage("кто на созвоне?", projects, synonyms).kind, "ignore");
assert.equal(parseGroupMessage("перезвоните +7 999 000-33-44", projects, synonyms).kind, "error");
const added = addedLine("Анна Иванова", true);
const unknown = addedLine("Борис Петров", false);
assert.equal(added, "Добавлен: Анна Иванова, статус Новый");
assert.equal(unknown.includes("проект не определён"), true);
assert.equal(`${added}\n${unknown}`.includes("+7999"), false);
const first = composeReply([added, unknown]);
const worked = groupLine({ id: "c1", name: "Анна Иванова", project: "Склад", status: "В работе", at: "2026-11-29T10:15:00" }, true, false);
const edited = composeReply([worked.text, unknown]);
assert.match(edited, /Анна Иванова: Взят в работу · 10:15/);
assert.equal(replyUnchanged(edited, edited), true);
assert.equal(replyUnchanged(first, edited), false);
assert.match(groupLine({ id: "c1", name: "Анна Иванова", project: "", status: "Недозвон" }, true, false).text, /НДЗ/);
assert.match(groupLine({ id: "c1", name: "Анна Иванова", project: "", status: "Стажировка", internshipDate: "2026-12-01" }, true, false).text, /Стажировка · выход 01\.12\.2026/);
assert.match(groupLine({ id: "c1", name: "Анна Иванова", project: "", status: "Заселение", settlementDate: "2026-12-05" }, true, false).text, /Заселение · 05\.12\.2026/);
assert.match(groupLine({ id: "c1", name: "Анна Иванова", project: "", status: "Отказ", reason: "нашёл другую работу" }, true, false).text, /Отказ · нашёл другую работу/);
assert.match(groupLine({ id: "c1", name: "Анна Иванова", project: "", status: "Вышел на смену" }, true, false).text, /Лид закрыт/);
const author = authorFrom({ id: 42, username: "vlad", first_name: "Владислав" });
assert.equal(author.telegramId, "42");
assert.equal(author.username, "@vlad");
assert.equal(author.name, "Владислав");
let chat = defaultChatConfig();
const other = considerChat(chat, { id: 7, title: "Другой чат", type: "supergroup" });
assert.equal(other.accept, false);
const learned = considerChat(chat, { id: -100, title: "Мегамозги Задачи", type: "supergroup" });
assert.equal(learned.accept, true);
assert.equal(learned.learned, true);
assert.equal(learned.config.chatId, -100);
const bound = considerChat(learned.config, { id: 7, title: "Мегамозги Задачи", type: "group" });
assert.equal(bound.accept, false);
const chatFile = join(mkdtempSync(join(tmpdir(), "ws-recruiter-chat-")), "recruiter-chat.json");
saveChatConfig(chatFile, learned.config);
assert.equal(statSync(chatFile).mode & 0o777, 0o600);
assert.equal(loadChatConfig(chatFile).chatId, -100);
console.log("PASS: group chat parses recruiter messages and edits the same reply");

// --- ФИО в нижнем регистре ---
{
  const open = [{ id: "mv", name: "М.Видео Чехов" }, { id: "kt", name: "Катрен" }];
  const syn = { "М.Видео Чехов": ["м видео", "мвидео", "чехов"], "РЦ Верный": ["рц верный", "верный"] };
  const lower = parseGroupMessage("сайфуллоев мухаммадрофеъ\nТаджикистан\n19 лет\n89778170000\nКатрен", open, syn);
  assert.equal(lower.kind, "ok");
  if (lower.kind === "ok") { assert.equal(lower.candidates[0].name, "Сайфуллоев Мухаммадрофеъ"); assert.equal(lower.candidates[0].projectId, "kt"); }
  const inline = parseGroupMessage("исхан жабраилов 79030310000 ва", open, syn);
  assert.equal(inline.kind === "ok" && inline.candidates[0].name, "Исхан Жабраилов");
  assert.equal(inline.kind === "ok" && inline.candidates[0].messenger, "WhatsApp");
  const verny = parseGroupMessage("Жабраилов Исхан\n79030310000 (ва на номере)\nЛюбимая чечня на связи\nРЦ Верный, грузчик\nНуждается в работе", open, syn);
  assert.equal(verny.kind === "ok" && verny.candidates[0].name, "Жабраилов Исхан");
  const pair = parseGroupMessage("рамазониев мухсин 89990000001\nфарида 89990000002\nоба в мвм чехов", open, syn);
  assert.equal(pair.kind, "ok");
  if (pair.kind === "ok") {
    assert.deepEqual(pair.candidates.map(item => item.name), ["Рамазониев Мухсин", "Фарида"]);
    assert.equal(pair.candidates.every(item => item.projectId === "mv"), true);
  }
  const shahid = parseGroupMessage("+79680000000\nшахид\nПолучил патен\nЗавтра бы хотел приехать м видео склал", open, syn);
  assert.equal(shahid.kind === "ok" && shahid.candidates[0].name, "Шахид");
  // не берём в имя страны, проекты, мессенджеры, стоп-слова
  assert.equal(parseGroupMessage("таджикистан 89990000003", open, syn).kind, "error");
  assert.equal(parseGroupMessage("катрен 89990000003", open, syn).kind, "error");
  assert.equal(parseGroupMessage("жена 89990000003", open, syn).kind, "error");
  assert.equal(parseGroupMessage("ватсап 89990000003", open, syn).kind, "error");
}

// --- Очередь постов (без обращения к рабочей базе) ---
{
  const dir = mkdtempSync(join(tmpdir(), "rq-"));
  const path = join(dir, "pending.json");
  const open = [{ id: "mv", name: "М.Видео Чехов" }];
  let appUp = false;
  const calls: any[] = [];
  const deps: QueueDeps = {
    async projects() { if (!appUp) throw new AppUnavailable("down"); return open; },
    async intake(body) {
      if (!appUp) throw new AppUnavailable("down");
      calls.push(body);
      if (body.project !== "mv") return { status: 409, body: { ok: false, error: "Выберите открытый проект" } };
      return { status: 200, body: { ok: true, id: `id${calls.length}`, name: body.name } };
    },
    synonyms: () => ({ "М.Видео Чехов": ["мвм чехов"] }),
    log: () => {}
  };
  const q = new PostQueue(path);
  assert.equal(q.enqueue({ chatId: -1, messageId: 10, text: "Иван Тест 89990000010 мвм чехов\nПётр Тест 89990000011 рц верный" }), "queued");
  assert.equal((statSync(path).mode & 0o777).toString(8), "600");
  assert.equal(q.enqueue({ chatId: -1, messageId: 10, text: "Иван Тест 89990000010 мвм чехов" }), "duplicate");
  // приложение закрыто — пост остаётся в очереди и переживает рестарт
  let res = await drainQueue(q, deps);
  assert.equal(res.appDown, true);
  assert.equal(new PostQueue(path).state.pending.length, 1);
  // приложение открылось — один добавлен, второй осмысленно отклонён (4xx), пост снят с очереди
  appUp = true;
  const q2 = new PostQueue(path);
  res = await drainQueue(q2, deps);
  assert.equal(res.appDown, false);
  assert.equal(q2.state.pending.length, 0);
  assert.equal(calls.length, 2);
  assert.deepEqual(q2.state.processed["-1:10"].done, ["p:9990000010"]);
  // повтор того же поста после рестарта (Telegram прислал снова) — не дублируется
  assert.equal(new PostQueue(path).enqueue({ chatId: -1, messageId: 10, text: "Иван Тест 89990000010 мвм чехов" }), "duplicate");
  // правка поста: уже добавленный кандидат не отправляется повторно, новый — добавляется
  const q3 = new PostQueue(path);
  assert.equal(q3.enqueue({ chatId: -1, messageId: 10, text: "Иван Тест 89990000010 мвм чехов\nАнна Тест 89990000012 мвм чехов" }, true), "queued");
  await drainQueue(q3, deps);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].name, "Анна Тест");
  // 5xx от приложения — пост остаётся, попытка учтена
  const q4 = new PostQueue(path);
  q4.enqueue({ chatId: -1, messageId: 11, text: "Олег Тест 89990000013 мвм чехов" });
  const flaky: QueueDeps = { ...deps, intake: async () => ({ status: 503, body: { error: "Приложение ещё не готово" } }) };
  res = await drainQueue(q4, flaky);
  assert.equal(res.appDown, true);
  assert.equal(new PostQueue(path).state.pending[0].attempts, 1);
  assert.equal(maskPhones("тел +7 999 000-11-22"), "тел [phone]");
  assert.equal(candidateKey({ phone: "+79990000010", name: "x" }), "p:9990000010");
}
console.log("PASS: queue + lowercase names");
