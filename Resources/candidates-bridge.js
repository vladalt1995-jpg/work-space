/* Candidates screen adapter. Reads the live list and calls the existing
   actions. It does not copy records or invent statuses. */
const candidatesSavedView = { id: "" };

function candidateStatusChoices(current) {
  const select = document.createElement("select");
  select.innerHTML = stOpts(current);
  const choices = [...select.options].map(option => option.textContent || "").filter(Boolean);
  if (current && !choices.includes(current)) choices.unshift(current);
  return choices;
}

function candidateWhen(value) {
  if (!value) return "";
  try { return tl(value); } catch { return value; }
}

function candidateScheduled(person) {
  try {
    return typeof InternshipModel !== "undefined" && InternshipModel.list(person).some(event => event.outcome === "scheduled");
  } catch {
    return false;
  }
}

function candidateMark(value, flag) {
  if (value) return value;
  return flag ? "✓" : "—";
}

window.workSpaceCandidatesSnapshot = () => {
  const query = String(fC.q || "");
  const needle = query.toLowerCase();
  const match = matcher(needle);
  const view = fC.view || "list";
  const sort = fC.sort || { k: "date", d: -1 };
  const all = S.cands.filter(person => (!fC.proj || person.project === fC.proj) && match([person.name, person.source, person.phone, person.messengerContact, person.inn, person.snils, person.jumpNo, person.kugoNo]));
  const archived = new Set(all.filter(isArch));
  const pool = fC.arch ? all.filter(person => archived.has(person)) : needle ? all : all.filter(person => !archived.has(person));
  const signature = [fC.q, fC.proj, fC.stat, fC.arch, view, sort.k, sort.d].join("|");
  if (fC.fk !== signature) { fC.fk = signature; fC.lim = PAGE; fC.bx = {}; }
  const sortKey = CAND_SORT[sort.k] || CAND_SORT.date;
  const ordered = pool.slice().sort((left, right) => {
    const a = sortKey(left), b = sortKey(right);
    return (a < b ? -1 : a > b ? 1 : 0) * sort.d;
  });
  const list = view === "board" ? ordered : ordered.filter(person => !fC.stat || person.status === fC.stat);
  const counts = {};
  for (const person of pool) counts[person.status] = (counts[person.status] || 0) + 1;
  const stageNames = (pool.some(person => person.status === LOST) ? [...STAGES, LOST] : [...STAGES]).filter((name, index, names) => names.indexOf(name) === index);
  const limit = fC.lim || PAGE;
  const shown = list.slice(0, limit);
  const preferences = candidatePreferences();
  const recruiters = new Set();
  // One option list per status instead of parsing a <select> for every row and board card.
  const choices = new Map();
  const statusChoices = status => {
    if (!choices.has(status)) choices.set(status, candidateStatusChoices(status));
    return choices.get(status);
  };
  const row = person => {
    const label = recruiterLabel(person);
    if (label) recruiters.add(label);
    return {
      id: person.id,
      date: person.date || "",
      name: person.name || "Без имени",
      phone: person.phone || "",
      messenger: person.messenger || "",
      messengerContact: person.messengerContact || "",
      project: person.project || "",
      source: person.source || "",
      status: person.status || "",
      statuses: statusChoices(person.status),
      citizen: person.citizen || "",
      contract: person.contract || "",
      jump: candidateMark(person.jumpNo, person.jump),
      qugo: candidateMark(person.kugoNo, person.kugo),
      archived: !fC.arch && archived.has(person),
      recruiter: label,
      hidden: !!(recruiterListFilter && label !== recruiterListFilter),
      selected: nativeCandidateSelection.has(person.id),
      planExit: candidateWhen(person.planExit),
      nextContact: candidateWhen(person.nextContact),
    };
  };
  const rows = shown.map(row);
  const visibleIds = rows.map(item => item.id);
  const board = stageNames.filter(name => STAGES.includes(name) || name === LOST).map(name => {
    const people = ordered.filter(person => person.status === name);
    const cut = (fC.bx || {})[name] ? people.length : 40;
    return { name, title: name === LOST ? name + " (история)" : name, count: people.length, more: Math.max(0, people.length - cut), droppable: name !== LOST, cards: people.slice(0, cut).map(row) };
  });
  const empty = !S.cands.length;
  return {
    kpis: {
      open: S.cands.filter(isOpen).length,
      internships: S.cands.filter(candidateScheduled).length,
      hired: S.cands.filter(person => person.status === HIRED).length,
      total: S.cands.length,
    },
    query,
    project: fC.proj || "",
    projects: projects(),
    view,
    sort: { key: sort.k, dir: sort.d },
    status: fC.stat || "",
    archive: !!fC.arch,
    archiveDays: archDays(),
    archiveOptions: ARCH_OPTS.map(([value, label]) => ({ value, label })),
    archiveCount: archived.size,
    archiveTitle: "Кандидаты в итоговом статусе без изменений дольше " + archDays() + " дн.",
    stages: stageNames.map(name => ({ name, count: counts[name] || 0, color: (typeof STC !== "undefined" && STC[name]) || "" })),
    poolCount: pool.length,
    rows,
    shown: Math.min(limit, list.length),
    total: list.length,
    more: list.length > limit ? Math.min(PAGE, list.length - limit) : 0,
    board,
    hidden: preferences.hiddenColumns.slice(),
    savedViews: preferences.views.map(view => ({ id: view.id, name: view.name })),
    savedViewId: candidatesSavedView.id,
    recruiters: [...recruiters].sort(),
    recruiter: recruiterListFilter,
    selectedCount: nativeCandidateSelection.size,
    visibleIds,
    messengers: MSG.slice(),
    sources: SRC.slice(),
    citizens: ["РФ", "Мигрант"],
    contracts: ["Есть", "Нет"],
    createStatuses: candidateStatusChoices(FLOW[0]),
    today: today(),
    emptyTitle: empty ? "Пока нет кандидатов" : "Ничего не найдено",
    emptyText: empty ? "Добавьте первого кандидата в форме выше. Статусы, даты звонков и переход в штат появятся сами." : (fC.arch ? "В архиве пока никого нет." : "Измените поиск или фильтры."),
  };
};

window.workSpaceCandidatesAct = (action, payload = {}) => {
  const person = () => S.cands.find(item => item.id === payload.id);
  if (action === "query") { fC.q = String(payload.query || ""); typed("#fq"); return; }
  if (action === "project") { fC.proj = String(payload.project || ""); refresh(); return; }
  if (action === "view") { fC.view = payload.view === "board" ? "board" : "list"; refresh(); return; }
  if (action === "status") { fC.stat = String(payload.status || ""); refresh(); return; }
  if (action === "archive") { fC.arch = !fC.arch; fC.stat = ""; refresh(); return; }
  if (action === "archiveDays") { S.cfg.archDays = Number(payload.days); save(); refresh(); return; }
  if (action === "sort") {
    const key = String(payload.key || "date");
    const current = fC.sort || { k: "date", d: -1 };
    fC.sort = { k: key, d: current.k === key ? -current.d : 1 };
    refresh();
    return;
  }
  if (action === "more") { fC.lim = (fC.lim || PAGE) + PAGE; refresh(); return; }
  if (action === "moreAll") { fC.lim = 1e9; refresh(); return; }
  if (action === "boardMore") { (fC.bx = fC.bx || {})[payload.status] = true; refresh(); return; }
  if (action === "setStatus") { const found = person(); if (found) { setStatus(found, payload.status); refresh(); } return; }
  if (action === "open") { if (payload.id) openCard(payload.id); return; }
  if (action === "delete") {
    const found = person();
    if (found) delUndo("cands", found.id, "Кандидат «" + (found.name || "Без имени") + "» удалён");
    return;
  }
  if (action === "add") { addCandidate(); return; }
  if (action === "export") {
    exportCSV("kandidaty.csv",
      ["Дата", "Кандидат", "Телефон", "Проект", "Откуда", "Статус", "Гражданство", "Договор", "Jump установлен", "Номер Jump", "Qugo установлен", "Номер Qugo", "Заметка", "Мессенджер", "Контакт в мессенджере", "Причина отказа", "ИНН", "СНИЛС", "Связаться", "Плановый выход"],
      S.cands.map(item => [item.date, item.name, item.phone, item.project, item.source, item.status, item.citizen, item.contract, item.jump ? "да" : "нет", item.jumpNo, item.kugo ? "да" : "нет", item.kugoNo, item.note, item.messenger, item.messengerContact, item.reason, item.inn, item.snils, item.nextContact, item.planExit]));
    return;
  }
  if (action === "select") {
    if (payload.selected) nativeCandidateSelection.add(payload.id); else nativeCandidateSelection.delete(payload.id);
    refresh();
    return;
  }
  if (action === "selectAll") {
    const ids = Array.isArray(payload.ids) ? payload.ids : [];
    ids.forEach(id => { if (payload.selected) nativeCandidateSelection.add(id); else nativeCandidateSelection.delete(id); });
    refresh();
    return;
  }
  if (action === "saveView") { saveCandidateView(); return; }
  if (action === "columns") { showCandidateColumns(); return; }
  if (action === "bulk") { bulkCandidates(); return; }
  if (action === "applyView") {
    const preferences = candidatePreferences();
    const saved = preferences.views.find(view => view.id === payload.id);
    candidatesSavedView.id = saved ? saved.id : "";
    if (!saved) { refresh(); return; }
    Object.assign(fC, { q: saved.q || "", proj: saved.proj || "", stat: saved.stat || "", arch: !!saved.arch, view: saved.view || "list", sort: saved.sort || { k: "date", d: -1 } });
    refresh();
    return;
  }
  if (action === "removeView") {
    const preferences = candidatePreferences();
    preferences.views = preferences.views.filter(view => view.id !== candidatesSavedView.id);
    candidatesSavedView.id = "";
    save();
    refresh();
    return;
  }
  if (action === "recruiter") { recruiterListFilter = String(payload.recruiter || ""); refresh(); return; }
  if (action === "call") { const found = person(); if (found) callCandidate(found).catch(error => alert(error.message)); return; }
  if (action === "write") { const found = person(); if (found) writeCandidate(found).catch(error => alert(error.message)); return; }
};

window.workSpaceStripeDesign = window.workSpaceStripeDesign || function () {
  try {
    const query = new URLSearchParams(location.search).get("design");
    if (query === "stripe" || query === "classic") return query === "stripe";
    const stored = localStorage.getItem("workspace.designSystem");
    if (stored === "stripe" || stored === "classic") return stored === "stripe";
    return document.documentElement.dataset.design === "stripe";
  } catch (error) {
    return false;
  }
};
if (!window.workSpaceDesignWatch) {
  window.workSpaceDesignWatch = true;
  window.addEventListener("workspace-settings", (event) => {
    const design = event.detail && event.detail.design;
    if (design !== "classic" && design !== "stripe") return;
    if (typeof tab === "undefined" || (tab !== "cands" && tab !== "today")) return;
    if (typeof refresh === "function") refresh();
  });
}
const previousCandidatesScreen = VIEWS.cands;
VIEWS.cands = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "cands";
    app.innerHTML = '<div id="ws-cands-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  previousCandidatesScreen();
};
