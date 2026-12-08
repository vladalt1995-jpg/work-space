/* Recruiter intake. Phone stays on c.phone. Payroll is not read or written. */
const RecruiterIntake = (() => {
  const digits = value => String(value || "").replace(/\D/g, "").slice(-10);
  function leadBox(data) {
    if (!data.desktopLeadGen || data.desktopLeadGen.version !== 1 || !Array.isArray(data.desktopLeadGen.projects)) data.desktopLeadGen = {version: 1, projects: []};
    return data.desktopLeadGen;
  }
  function openProjects(data) {
    return leadBox(data).projects.filter(item => item && item.open && item.name).map(item => ({id: String(item.id), name: String(item.name), headcount: Number(item.headcount) || 0}));
  }
  function findDuplicate(data, phone) {
    const key = digits(phone);
    if (key.length < 7) return null;
    return (data.cands || []).find(item => digits(item.phone) === key) || null;
  }
  function bitrixNote(note, url) {
    const kept = String(note || "").split("\n").map(line => line.trim()).filter(line => line && !line.startsWith("Битрикс:"));
    kept.push("Битрикс: " + String(url || "").trim());
    return kept.join("\n");
  }
  function hasBitrix(note) { return String(note || "").split("\n").some(line => line.trim().startsWith("Битрикс:")); }
  function profileNote(comment, phone, messenger, citizen) {
    const lines = [commentWithoutPhone(comment, phone)];
    const knownMessenger = ["Telegram", "Max", "WhatsApp"];
    const knownCitizen = ["РФ", "Мигрант"];
    if (messenger && !knownMessenger.includes(messenger)) lines.push("Мессенджер: " + messenger);
    if (citizen && !knownCitizen.includes(citizen)) lines.push("Гражданство: " + citizen);
    return lines.filter(Boolean).join("\n");
  }
  function commentWithoutPhone(comment, phone) {
    const key = digits(phone);
    return String(comment || "").split("\n").filter(line => {
      const found = digits(line);
      return !key || found !== key;
    }).join("\n").trim();
  }
  return {digits, leadBox, openProjects, findDuplicate, bitrixNote, hasBitrix, commentWithoutPhone, profileNote};
})();
function recruiterBitrixNote(note, url) { return RecruiterIntake.bitrixNote(note, url); }
function recruiterOpenProjects(data) { return RecruiterIntake.openProjects(data); }

function recruiterIncoming(input) {
  const raw = input && input.recruiter;
  if (!raw || typeof raw !== "object") return null;
  const next = {name: String(raw.name || "").trim(), telegramId: String(raw.telegramId || "").trim(), username: String(raw.username || "").trim()};
  return next.name || next.telegramId || next.username ? next : null;
}
function recruiterMerge(current, incoming) {
  const rows = (Array.isArray(current) ? current : []).map(item => ({name: String(item && item.name || "").trim(), telegramId: String(item && item.telegramId || "").trim(), username: String(item && item.username || "").trim()})).filter(item => item.name || item.telegramId || item.username);
  const next = recruiterIncoming({recruiter: incoming});
  if (!next) return rows;
  const index = next.telegramId ? rows.findIndex(item => item.telegramId === next.telegramId) : -1;
  if (index >= 0) rows[index] = {name: next.name || rows[index].name, telegramId: rows[index].telegramId, username: next.username || rows[index].username};
  else rows.push(next);
  return rows;
}
function recruiterLabel(candidate) {
  return recruiterMerge(candidate && candidate.recruiter, null).map(item => [item.name, item.username].filter(Boolean).join(" ")).filter(Boolean).join(", ");
}
function recruiterAttach(candidate, input) {
  const rows = recruiterMerge(candidate.recruiter, input && input.recruiter);
  if (rows.length) candidate.recruiter = rows;
}
function recruiterRestore(candidate, now, input) {
  recruiterAttach(candidate, input);
  candidate.desktopArchive = {archived: false, at: now};
  if (candidate.status !== "Взять в работу" && typeof setStatus === "function") setStatus(candidate, "Взять в работу");
  else { candidate.status = "Взять в работу"; (candidate.log = candidate.log || []).push({t: now, s: "Взять в работу"}); if (typeof save === "function") save(); }
  return {ok: true, id: candidate.id, name: candidate.name || "", restored: true};
}
function recruiterCreate(input, now) {
  const wanted = String(input.project || "").trim();
  const project = wanted ? RecruiterIntake.openProjects(S).find(item => item.id === wanted || item.name === wanted) : null;
  if (wanted && !project) return {ok: false, error: "Выберите открытый проект"};
  const phone = String(input.phone || "").trim();
  if (RecruiterIntake.digits(phone).length < 10) return {ok: false, error: "Нужен телефон"};
  const existing = RecruiterIntake.findDuplicate(S, phone);
  if (existing) return recruiterRestore(existing, now, input);
  const age = Number(input.age);
  const candidate = {
    id: uid(), name: String(input.name || "").trim(), phone, messenger: ["Telegram", "Max", "WhatsApp"].includes(input.messenger) ? input.messenger : "", messengerContact: String(input.messengerContact || "").trim(),
    project: project ? project.name : "", citizen: input.citizen === "Мигрант" ? "Мигрант" : "РФ", note: RecruiterIntake.profileNote(input.comment, phone, input.messenger, input.citizen), reason: "",
    date: typeof today === "function" ? today() : now.slice(0, 10), status: "В работе", contract: "Не указано", source: "Лидогенерация",
    nextContact: "", planExit: "", jump: false, kugo: false, jumpNo: "", kugoNo: "", inn: "", snils: "", log: [{t: now, s: "В работе"}],
    age: Number.isFinite(age) ? age : "", internshipDate: "", settlementDate: "", recruiter: recruiterMerge([], input && input.recruiter)
  };
  if (!candidate.recruiter.length) delete candidate.recruiter;
  if (!candidate.name) return {ok: false, error: "Нужно имя"};
  S.cands.push(candidate);
  if (typeof PeopleModel !== "undefined") PeopleModel.ensure(S, uid);
  if (typeof setStatus === "function") setStatus(candidate, "Взять в работу");
  else { candidate.status = "Взять в работу"; candidate.log.push({t: now, s: "Взять в работу"}); if (typeof save === "function") save(); }
  return {ok: true, id: candidate.id, name: candidate.name, restored: false};
}
if (typeof window !== "undefined") {
  window.workSpaceRecruiterProjects = () => RecruiterIntake.openProjects(S);
  window.workSpaceRecruiterIntake = input => recruiterCreate(input || {}, new Date().toISOString());
  window.workSpaceRecruiterBitrix = (id, url) => {
  const candidate = (S.cands || []).find(item => item.id === id);
  const link = String(url || "").trim();
  if (!candidate || !/^https:\/\/\S+$/i.test(link)) return {ok: false, error: "Нужна ссылка https"};
  candidate.note = RecruiterIntake.bitrixNote(candidate.note, link);
  if (typeof save === "function") save();
  return {ok: true, id: candidate.id, hasBitrix: true};
};
window.workSpaceRecruiterState = id => {
  const candidate = (S.cands || []).find(item => item.id === id);
  if (!candidate) return null;
  const internship = typeof InternshipModel !== "undefined" ? [...InternshipModel.list(candidate)].map(event => InternshipModel.appointment(event)?.day).filter(Boolean).sort().at(-1) : "";
  return {id: candidate.id, name: candidate.name || "", project: candidate.project || "", status: candidate.status || "", reason: candidate.reason || "", internshipDate: candidate.internshipDate || internship || "", settlementDate: candidate.settlementDate || candidate.planExit || "", hasBitrix: RecruiterIntake.hasBitrix(candidate.note), at: (candidate.log || []).slice().reverse().find(item => item.s === candidate.status)?.t || ""};
};
}

if (typeof TABS !== "undefined" && !TABS.some(item => item[0] === "leads")) {
  const settings = TABS.findIndex(item => item[0] === "settings");
  const row = ["leads", "Лидогенерация"];
  if (settings >= 0) TABS.splice(settings, 0, row); else TABS.push(row);
  if (typeof ICONS !== "undefined") ICONS.leads = ICONS.cands;
}
if (typeof VIEWS !== "undefined") VIEWS.leads = () => {
  const box = RecruiterIntake.leadBox(S);
  const rows = box.projects.map(item => `<tr><td>${esc(item.name)}</td><td><input type="number" min="0" data-lead-count="${esc(item.id)}" value="${Number(item.headcount) || 0}"></td><td><input type="checkbox" data-lead-open="${esc(item.id)}" ${item.open ? "checked" : ""}></td><td>${item.open ? "открыт" : "закрыт"}</td></tr>`).join("");
  $("#app").innerHTML = `<div class="card"><h2>Лидогенерация</h2><p class="mu">Открытые проекты и количество людей. Суммы ФОТ здесь не показываются и не меняются.</p><div class="row"><label>Проект<input id="lead-name" placeholder="Склад"></label><label>Людей<input id="lead-count" type="number" min="0" value="1"></label><button class="b" id="lead-add" type="button">Открыть набор</button></div></div><div class="card wrap"><table><tr><th>Проект</th><th>Людей</th><th>Набор</th><th></th></tr>${rows || `<tr><td colspan="4">Открытых проектов пока нет</td></tr>`}</table></div>`;
  $("#app").dataset.screen = "leads";
  $("#lead-add").onclick = () => {
    const name = $("#lead-name").value.trim();
    if (!name) return;
    RecruiterIntake.leadBox(S).projects.push({id: uid(), name, headcount: Number($("#lead-count").value) || 0, open: true});
    save(); refresh();
  };
  $("#app").onchange = event => {
    const count = event.target.dataset.leadCount, open = event.target.dataset.leadOpen;
    const item = RecruiterIntake.leadBox(S).projects.find(project => project.id === (count || open));
    if (!item) return;
    if (count) item.headcount = Number(event.target.value) || 0;
    if (open) item.open = event.target.checked;
    save();
  };
};
let recruiterListFilter = "";
if (typeof workSpaceCardSnapshot === "function") {
  const previousCard = workSpaceCardSnapshot;
  workSpaceCardSnapshot = id => {
    const card = previousCard(id);
    const candidate = typeof S === "undefined" ? null : (S.cands || []).find(item => item.id === id);
    if (card) card.recruiter = recruiterLabel(candidate);
    return card;
  };
}
if (typeof openCard === "function") {
  const previousOpen = openCard;
  openCard = id => {
    previousOpen(id);
    const candidate = (S.cands || []).find(item => item.id === id);
    const label = recruiterLabel(candidate);
    const host = document.querySelector("#cdlg .cdb");
    if (!host || !label || host.querySelector("[data-recruiter]")) return;
    const line = document.createElement("p");
    line.className = "mu";
    line.dataset.recruiter = "";
    line.textContent = "Рекрутер: " + label;
    const grid = host.querySelector(".cgrid");
    if (grid) grid.after(line); else host.append(line);
  };
}
if (typeof VIEWS !== "undefined" && typeof VIEWS.cands === "function") {
  const previousCandidates = VIEWS.cands;
  VIEWS.cands = () => {
    previousCandidates();
    const table = document.querySelector("#app .card.wrap.tall table");
    if (!table || !table.rows.length || table.querySelector("[data-recruiter-col]")) return;
    const head = document.createElement("th");
    head.dataset.recruiterCol = "";
    head.textContent = "Рекрутер";
    table.rows[0].append(head);
    const names = new Set();
    for (const row of [...table.rows].slice(1)) {
      const opener = row.querySelector("[data-open]");
      const candidate = opener && (S.cands || []).find(item => item.id === opener.dataset.open);
      const label = recruiterLabel(candidate);
      if (label) names.add(label);
      const cell = document.createElement("td");
      cell.textContent = label;
      row.append(cell);
      if (recruiterListFilter && label !== recruiterListFilter) row.hidden = true;
    }
    const tools = document.querySelector("#app .native-candidate-tools");
    if (!tools || !names.size || tools.querySelector("[data-recruiter-filter]")) return;
    const filter = document.createElement("label");
    filter.append("Рекрутер ");
    const select = document.createElement("select");
    select.dataset.recruiterFilter = "";
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "Все";
    select.append(all);
    for (const name of [...names].sort()) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.append(option);
    }
    select.value = recruiterListFilter;
    select.onchange = () => { recruiterListFilter = select.value; if (typeof refresh === "function") refresh(); };
    filter.append(select);
    tools.append(filter);
  };
}
