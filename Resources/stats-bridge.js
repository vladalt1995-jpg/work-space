/* Stripe statistics screen. Counts stay on the existing helpers.
   Classic still runs the previous VIEWS.stats, including the internship card. */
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

function statsRows(list, key) {
  return Object.entries(grp(list, key)).sort((a, b) => b[1].length - a[1].length).map(([name, rows]) => {
    const hired = rows.filter(item => item.status === HIRED).length;
    const lost = rows.filter(item => item.status === LOST).length;
    const refused = rows.filter(item => item.status === REFUSED).length;
    const done = hired + lost;
    return { name, total: rows.length, hired, lost, refused, show: pct(hired, done), rate: done ? hired / done : 0 };
  });
}

window.workSpaceStatsSnapshot = () => {
  const list = S.cands.filter(item => (!fStat.proj || item.project === fStat.proj) && (!fStat.month || item.date.startsWith(fStat.month)));
  const by = {};
  for (const stage of [...STAGES, LOST]) by[stage] = [];
  for (const item of list) (by[item.status] = by[item.status] || []).push(item);
  const hired = by[HIRED] || [];
  const lost = by[LOST] || [];
  const refused = by[REFUSED] || [];
  const open = list.filter(isOpen);
  const done = hired.length + lost.length;
  const share = (match) => pct(hired.filter(match).length, hired.length);
  const start = mon(today());
  const intern = typeof InternshipModel !== "undefined" && InternshipModel.analytics
    ? InternshipModel.analytics(S.cands, { month: fStat.month, project: fStat.proj })
    : { events: 0, people: 0, scheduled: 0, attended: 0, missed: 0, cancelled: 0, rescheduled: 0, attendedPeople: 0, converted: 0 };
  return {
    project: fStat.proj || "",
    month: fStat.month || "",
    projects: typeof projects === "function" ? projects() : [],
    kpis: [
      { label: "Всего кандидатов", value: String(list.length), tone: "" },
      { label: "Вышли на смену", value: String(hired.length), tone: "pos" },
      { label: "Не дошли", value: String(lost.length), tone: "neg" },
      { label: "Отказ", value: String(refused.length), tone: "" },
      { label: "В работе", value: String(open.length), tone: "" },
      { label: "Явка (вышли / итог)", value: pct(hired.length, done), tone: "" },
      { label: "С трудовым договором", value: share(item => item.contract === "Есть"), tone: "" },
      { label: "Мигранты среди вышедших", value: share(item => item.citizen === "Мигрант"), tone: "" },
      { label: "Установили Jump", value: share(item => item.jump), tone: "" },
      { label: "Установили Qugo", value: share(item => item.kugo), tone: "" },
    ],
    weeks: wkCounts(list).map((count, index) => ({ label: tl(addD(start, -7 * (7 - index))), count })),
    outcome: { hired: hired.length, lost: lost.length, open: open.length, refused: refused.length, attendance: pct(hired.length, done) },
    funnel: STAGES.map(stage => ({ stage, count: (by[stage] || []).length })),
    compare: Object.entries(grp(list, "project")).map(([label, rows]) => ({
      label,
      hired: rows.filter(item => item.status === HIRED).length,
      lost: rows.filter(item => item.status === LOST).length,
      refused: rows.filter(item => item.status === REFUSED).length,
      open: rows.filter(isOpen).length,
    })).sort((a, b) => (b.hired + b.lost + b.refused + b.open) - (a.hired + a.lost + a.refused + a.open)),
    tables: [
      { title: "По источникам", rows: statsRows(list, "source") },
      { title: "По складам / проектам", rows: statsRows(list, "project") },
      { title: "РФ / мигранты", rows: statsRows(list, "citizen") },
      { title: "Трудовой договор", rows: statsRows(list, "contract") },
    ],
    apps: "Вышедшие на смену, с приложениями: Jump — " + hired.filter(item => item.jump).length
      + ", Qugo — " + hired.filter(item => item.kugo).length
      + ", оба — " + hired.filter(item => item.jump && item.kugo).length
      + ", ни одного — " + hired.filter(item => !item.jump && !item.kugo).length + ".",
    internship: [
      { label: "Событий", value: String(intern.events) },
      { label: "Кандидатов", value: String(intern.people) },
      { label: "Ожидаются", value: String(intern.scheduled) },
      { label: "Присутствовали", value: String(intern.attended) },
      { label: "Не явились", value: String(intern.missed) },
      { label: "Отменены", value: String(intern.cancelled) },
      { label: "Переносов", value: String(intern.rescheduled) },
      { label: "Вышли после стажировки", value: String(intern.converted) },
      { label: "Конверсия в выход", value: intern.attendedPeople ? Math.round(intern.converted / intern.attendedPeople * 100) + "%" : "—" },
    ],
    internshipChart: [
      { name: "Ожидаются", key: "scheduled", value: intern.scheduled },
      { name: "Присутствовали", key: "attended", value: intern.attended },
      { name: "Не явились", key: "missed", value: intern.missed },
      { name: "Отменены", key: "cancelled", value: intern.cancelled },
    ],
  };
};

window.workSpaceStatsAct = (action, payload = {}) => {
  if (action === "project") { fStat.proj = String(payload.project ?? ""); refresh(); return; }
  if (action === "month") { fStat.month = String(payload.month ?? ""); refresh(); }
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "stats") return;
  if (typeof refresh === "function") refresh();
});

const statsScreen = VIEWS.stats;
VIEWS.stats = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "stats";
    app.innerHTML = '<div id="ws-stats-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  statsScreen();
};
