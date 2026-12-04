/* Stripe staff screen. Counts follow the classic staff view; the card stays #sdlg. */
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

function staffScreenModel() {
  const sort = fSt.sort || { k: "project", d: 1 };
  const signature = [fSt.q, fSt.proj, fSt.stat, sort.k, sort.d].join("|");
  if (fSt.fk !== signature) { fSt.fk = signature; fSt.lim = PAGE; }
  const archiveCount = S.staff.filter(row => row.desktopArchive?.archived === true && (!fSt.proj || row.project === fSt.proj)).length;
  const base = S.staff.filter(row => (!fSt.proj || row.project === fSt.proj) && (fSt.stat === "Архив" ? row.desktopArchive?.archived === true : row.desktopArchive?.archived !== true));
  const working = base.filter(row => row.status === SS[0] && row.desktopArchive?.archived !== true);
  const migrants = working.filter(row => row.citizen === "Мигрант");
  const migrantsContract = migrants.filter(row => row.contract === "Есть");
  const migrantsOpen = migrants.filter(row => row.contract !== "Есть");
  const withContract = working.filter(row => row.contract === "Есть").length;
  const match = matcher(String(fSt.q || "").toLowerCase());
  const pool = base.filter(row => match([row.name, row.position, row.project, row.phone]));
  const key = STAFF_SORT[sort.k] || STAFF_SORT.project;
  const list = pool.filter(row => fSt.stat === "Все" || fSt.stat === "Архив" || row.status === fSt.stat)
    .sort((a, b) => ((key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * sort.d) || String(a.name || "").localeCompare(String(b.name || ""), "ru"));
  const limit = fSt.lim || PAGE;
  const groups = grp(working, "project");
  const filters = ["Работает", "Уволен", "Все", "Архив"].map(label => ({
    key: label,
    label,
    count: label === "Архив" ? archiveCount : label === "Все" ? pool.length : pool.filter(row => row.status === label).length,
  }));
  return {
    q: fSt.q || "",
    project: fSt.proj || "",
    status: fSt.stat || "Работает",
    sort: { key: sort.k, dir: sort.d },
    projects: typeof projects === "function" ? projects() : [],
    statuses: SS.slice(),
    citizens: ["РФ", "Мигрант"],
    contracts: ["Не указано", "Есть", "Нет"],
    today: today(),
    kpis: {
      working: working.length,
      rf: working.length - migrants.length,
      migrants: migrants.length,
      migrantsContract: migrantsContract.length,
      migrantsOpen: migrantsOpen.length,
      contractRate: pct(withContract, working.length),
      fired: base.length - working.length,
    },
    missing: migrantsOpen.map(row => ({ id: row.id, name: row.name || "Без имени" })),
    breakdown: Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([project, rows]) => {
      const migrantRows = rows.filter(row => row.citizen === "Мигрант");
      const covered = migrantRows.filter(row => row.contract === "Есть").length;
      return {
        project,
        working: rows.length,
        rf: rows.length - migrantRows.length,
        migrants: migrantRows.length,
        withContract: covered,
        withoutContract: migrantRows.length - covered,
        rate: migrantRows.length ? pct(covered, migrantRows.length) : "—",
        bar: migrantRows.length ? covered / migrantRows.length * 100 : 100,
      };
    }),
    filters,
    rows: list.slice(0, limit).map(row => ({
      id: row.id,
      name: row.name || "Без имени",
      project: row.project || "",
      position: row.position || "",
      start: row.start || "",
      citizen: row.citizen || "РФ",
      contract: row.contract || "Не указано",
      status: row.status || SS[0],
    })),
    shown: Math.min(limit, list.length),
    total: list.length,
    more: list.length > limit ? Math.min(PAGE, list.length - limit) : 0,
    emptyTitle: S.staff.length ? "Ничего не найдено" : "Штат пока пуст",
    emptyText: "Сотрудники появляются сами, когда кандидат получает статус «Вышел на смену». Можно и добавить вручную в форме выше.",
  };
}

window.workSpaceStaffSnapshot = () => staffScreenModel();

window.workSpaceStaffAct = (action, payload = {}) => {
  if (action === "query") { fSt.q = String(payload.q ?? ""); typed("#sq"); return; }
  if (action === "project") { fSt.proj = String(payload.project ?? ""); refresh(); return; }
  if (action === "status") { fSt.stat = String(payload.status || "Работает"); refresh(); return; }
  if (action === "sort") {
    const key = String(payload.key || "project");
    const current = fSt.sort || { k: "project", d: 1 };
    fSt.sort = { k: key, d: current.k === key ? -current.d : 1 };
    refresh();
    return;
  }
  if (action === "more") { fSt.lim = (fSt.lim || PAGE) + PAGE; refresh(); return; }
  if (action === "moreAll") { fSt.lim = 1e9; refresh(); return; }
  if (action === "open") { if (payload.id) openStaff(payload.id); return; }
  if (action === "export") {
    exportCSV("shtat.csv",
      ["Сотрудник", "Проект", "Должность", "Дата выхода", "Гражданство", "Трудовой договор", "Дата оформления договора", "Статус", "Дата увольнения", "Телефон", "Заметка", "ИНН", "СНИЛС", "Мессенджер", "Контакт в мессенджере", "Jump №", "Qugo №", "Откуда"],
      S.staff.map(row => [row.name, row.project, row.position, row.start, row.citizen, row.contract, row.contractDate, row.status, row.end, row.phone, row.note, row.inn, row.snils, row.messenger, row.messengerContact, row.jumpNo, row.kugoNo, row.source]));
    return;
  }
  if (action === "field") {
    const row = S.staff.find(item => item.id === payload.id);
    const field = String(payload.field || "");
    if (!row || !["citizen", "contract", "status"].includes(field)) return;
    row[field] = payload.value;
    if (field === "status" && payload.value === "Уволен" && !row.end) row.end = today();
    save();
    refresh();
    return;
  }
  if (action === "delete") {
    const row = S.staff.find(item => item.id === payload.id);
    delUndo("staff", payload.id, "Сотрудник «" + ((row && row.name) || "Без имени") + "» удалён из штата");
    return;
  }
  if (action === "add") {
    const name = String(payload.name || "").trim();
    if (!name) return;
    S.staff.push(newStaff({
      name,
      project: String(payload.project || "").trim(),
      position: String(payload.position || "").trim(),
      start: payload.start || today(),
      citizen: payload.citizen || "РФ",
      contract: payload.contract || "Есть",
    }));
    save();
    refresh();
  }
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "staff") return;
  if (typeof refresh === "function") refresh();
});

const staffScreen = VIEWS.staff;
VIEWS.staff = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "staff";
    app.innerHTML = '<div id="ws-staff-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  staffScreen();
};
