/* Today screen adapter. Adds the fields the list already had and calls the
   existing actions. It does not replace status changes, tasks, or the card. */
const previousTodaySnapshot = window.workSpaceTodaySnapshot;
const previousTodayCard = window.workSpaceCardSnapshot;

function todayContact(id) {
  const person = (S.cands || []).find(item => item.id === id);
  if (!person) return { messenger: "", color: "" };
  return {
    messenger: [person.messenger, person.messengerContact].filter(Boolean).join(" ").trim(),
    color: (typeof STC !== "undefined" && STC[person.status]) || "",
  };
}

function todayTaskRow(row) {
  const full = (typeof taskList === "function" ? taskList() : []).find(item => item.id === row.id) || row;
  const person = (S.cands || []).find(item => item.id === full.candId);
  let whenLabel = "";
  let late = false;
  if (typeof TaskModel !== "undefined") {
    const time = TaskModel.due(full);
    late = !full.done && time < Date.now();
    const date = Number.isFinite(time)
      ? new Date(time).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", year: "numeric" })
      : "Без срока";
    const completed = full.done && Number.isFinite(Date.parse(full.completedAt))
      ? " · выполнено " + new Date(full.completedAt).toLocaleDateString("ru-RU")
      : "";
    whenLabel = date + completed;
  }
  return {
    ...row,
    done: !!full.done,
    candName: person ? (person.name || "Без имени") : "",
    candMissing: !person && !!full.candId,
    project: person && person.project || "",
    whenLabel,
    late,
  };
}

window.workSpaceTodaySnapshot = () => {
  const snap = previousTodaySnapshot ? previousTodaySnapshot() : null;
  if (!snap) return snap;
  try {
    const day = today();
    const perDay = {};
    for (const person of S.cands) perDay[person.date] = (perDay[person.date] || 0) + 1;
    const withContact = row => ({ ...row, ...todayContact(row.id) });
    return {
      ...snap,
      calls: (snap.calls || []).map(withContact),
      exits: (snap.exits || []).map(withContact),
      stale: (snap.stale || []).map(withContact),
      funnel: (snap.funnel || []).map(item => ({ ...item, color: (typeof STC !== "undefined" && STC[item.status]) || "" })),
      series: Array.from({ length: 14 }, (_, index) => perDay[addD(day, index - 13)] || 0),
      expanded: {
        calls: !!(typeof tdAll !== "undefined" && tdAll.calls),
        exits: !!(typeof tdAll !== "undefined" && tdAll.exits),
        mig: !!(typeof tdAll !== "undefined" && tdAll.mig),
      },
      summary: {
        open: S.cands.filter(isOpen).length,
        tasks: taskList().filter(item => !item.done && !item.suspended).length,
        staff: S.staff.filter(item => item.status === "Работает").length,
        projects: projects().length,
      },
      tasks: {
        total: snap.tasks ? snap.tasks.total : 0,
        rows: ((snap.tasks && snap.tasks.rows) || []).map(todayTaskRow),
      },
    };
  } catch {
    return snap;
  }
};

window.workSpaceCardSnapshot = id => {
  const card = previousTodayCard ? previousTodayCard(id) : null;
  if (!card || !Array.isArray(card.chronology)) return card;
  return {
    ...card,
    chronology: card.chronology.map(row => ({ ...row, when: typeof fdt === "function" ? fdt(row.at) : (row.when || "") })),
  };
};

window.workSpaceOpenStaff = id => { if (typeof openStaff === "function") openStaff(id); };

window.workSpaceTodayExpand = key => {
  if (typeof tdAll === "undefined") return;
  if (key !== "calls" && key !== "exits" && key !== "mig") return;
  tdAll[key] = true;
  refresh();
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
const previousTodayScreen = VIEWS.today;
VIEWS.today = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "today";
    app.innerHTML = '<div id="ws-today-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  previousTodayScreen();
};
