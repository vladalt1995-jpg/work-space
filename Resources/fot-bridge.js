/* Stripe payroll screen. Numbers come from the existing payroll helpers.
   This file does not invent a second formula. */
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

function payrollView() {
  const ym = fFot.ym;
  const pi = S.fot.filter(f => !fFot.proj || f.project === fFot.proj);
  const items = pi.filter(f => !ym || fotMonth(f) === ym);
  const inItems = new Set(items);
  const gAll = groupPeriods(pi);
  const gI = gAll.filter(g => g.list.some(f => inItems.has(f)));
  const tf = sumFact(items);
  const cov = new Set();
  for (const f of items) for (let d = f.from, i = 0; d <= f.to && i < 800; d = addD(d, 1), i++) if (!ym || d.startsWith(ym)) cov.add(d);
  const mdays = ym ? new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate() : 0;
  const base = fFot.cm === "12" ? gAll.slice(-12) : fFot.cm === "all" ? gAll : gI;
  return { ym, pi, items, inItems, gAll, gI, tf, cov, mdays, base };
}

function payrollAxis(iso) {
  const d = ld(iso);
  return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1);
}

function payrollScreenFields() {
  const view = payrollView();
  const names = typeof MF !== "undefined" ? MF : ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const now = new Date();
  const current = now.getFullYear() + "-" + pad2(now.getMonth() + 1);
  const bounds = fotMonthBounds(current);
  const monthMode = fotUiState.chart === "month";
  const periodPoints = view.base.map(group => ({
    label: payrollAxis(group.from),
    fact: group.sum,
    hint: pl(group.from, group.to),
  }));
  const monthPoints = fotMonthSeries(S.fot, fotMonth).map(point => ({
    label: mlabel(point.month),
    fact: point.total,
    hint: mlabel(point.month),
  }));
  const points = monthMode ? monthPoints : periodPoints;
  const shares = Object.entries(grp(view.items, "project")).map(([project, rows]) => {
    const fact = sumFact(rows);
    return { project, fact, factLabel: rub(fact), share: pct(fact, view.tf) };
  }).sort((a, b) => b.fact - a.fact);
  const periods = view.gI.map((group, index) => {
    const key = (index + 1) + ". " + pl(group.from, group.to) + " (" + ndays(group.from, group.to) + " дн.)";
    return {
      key,
      label: pl(group.from, group.to),
      days: ndays(group.from, group.to),
      sumLabel: rub(group.sum),
      change: group.prev !== null ? change(group.prev, group.sum) : "",
      open: !!fotUiState.periods[key],
      rows: group.list.filter(row => view.inItems.has(row)).map(row => ({
        id: row.id,
        project: row.project || "",
        fact: num(row.fact),
      })),
    };
  });
  const last = points.length > 1 ? points[points.length - 1] : null;
  const prev = points.length > 1 ? points[points.length - 2] : null;
  const first = points.length > 1 ? points[0] : null;
  return {
    rule: fotRule(),
    chartRange: fFot.cm || "f",
    chartMode: monthMode ? "month" : "period",
    projects: typeof projects === "function" ? projects() : [],
    kpis: {
      title: view.ym ? mlabel(view.ym) + " · ФОТ" : "Все периоды · ФОТ",
      totalLabel: rub(view.tf),
      periods: view.gI.length,
      coveredLabel: String(view.cov.size) + (view.ym ? " из " + view.mdays : ""),
      averageLabel: view.cov.size ? rub(view.tf / view.cov.size) : "—",
    },
    scope: {
      records: S.fot.length,
      periods: groupPeriods(S.fot).length,
      totalLabel: fotExact(sumFact(S.fot)),
      shown: view.items.length,
      all: S.fot.length,
      active: !!fFot.ym || !!fFot.proj,
      monthLabel: fFot.ym ? mlabel(fFot.ym) : "",
      project: fFot.proj || "",
      hidden: view.items.length < S.fot.length,
    },
    periods,
    shares,
    chart: {
      points,
      recent: last && prev ? change(prev.fact, last.fact) : "",
      fromStart: last && first ? change(first.fact, last.fact) : "",
      startLabel: first ? first.hint : "",
    },
    entry: {
      month: current,
      from: bounds ? bounds.from : "",
      to: bounds ? bounds.to : "",
      months: fotMonthChoices(current, S.fot.map(fotMonth), now.getFullYear(), names).filter(choice => choice.value),
    },
  };
}

const readPayrollSnapshot = window.workSpaceFotSnapshot;
window.workSpaceFotSnapshot = () => Object.assign(
  typeof readPayrollSnapshot === "function" ? readPayrollSnapshot() : {},
  payrollScreenFields(),
);

window.workSpaceFotDescribe = (from, to) => {
  const start = String(from || "");
  const end = String(to || "");
  if (!start || !end) return "";
  if (end < start) return "Дата «по» раньше даты «с»";
  return "Период: " + pl(start, end) + " · " + ndays(start, end) + " дн.";
};

window.workSpaceFotShift = (from, days) => addD(String(from || ""), Number(days) || 0);

window.workSpaceFotWeek = from => {
  const start = String(from || "");
  if (!start) return null;
  const monday = mon(start);
  return { from: monday, to: addD(monday, 6) };
};

window.workSpaceFotBounds = month => fotMonthBounds(month);

window.workSpaceFotAudit = async () => {
  const report = await nativeBridge("auditFot");
  const current = report.current;
  const copies = report.backups;
  const identical = copies.filter(copy => !copy.error && copy.missing === 0 && copy.changed === 0).length;
  return "На диске: " + current.count + " записей · " + fotExact(current.total) + ". " + (report.sourceAvailable
    ? "Сверка с исходным файлом (" + report.sourceCount + " записей): отсутствует " + current.missing + ", изменено " + current.changed + ", добавлено " + current.added + ". Автокопий проверено: " + copies.length + "; исходные записи полностью совпадают в " + identical + "; ошибок чтения: " + copies.filter(copy => copy.error).length + "."
    : "Исходный файл недоступен для сравнения. Автокопий прочитано: " + copies.filter(copy => !copy.error).length + ".") + " Проверка не изменяет базу.";
};

window.workSpaceFotAct = (action, payload = {}) => {
  if (action === "month") { fFot.ym = String(payload.month || ""); refresh(); return; }
  if (action === "project") { fFot.proj = String(payload.project || ""); refresh(); return; }
  if (action === "all") { fFot.ym = ""; refresh(); return; }
  if (action === "reset") { fFot.ym = ""; fFot.proj = ""; fFot.cm = "f"; refresh(); return; }
  if (action === "rule") { S.cfg.rule = payload.rule === "start" ? "start" : "end"; save(); refresh(); return; }
  if (action === "chartRange") { fFot.cm = payload.range === "12" || payload.range === "all" ? payload.range : "f"; refresh(); return; }
  if (action === "chartMode") {
    fotUiState.chart = payload.mode === "month" ? "month" : "period";
    saveFotUi();
    refresh();
    return;
  }
  if (action === "togglePeriod") {
    const key = String(payload.key || "");
    fotUiState.periods = { ...fotUiState.periods, [key]: !fotUiState.periods[key] };
    saveFotUi();
    refresh();
    return;
  }
  if (action === "fact") {
    const row = S.fot.find(item => item.id === payload.id);
    if (row) { row.fact = num(payload.fact); save(); refresh(); }
    return;
  }
  if (action === "delete") {
    const row = S.fot.find(item => item.id === payload.id);
    delUndo("fot", payload.id, "Запись ФОТ" + (row ? " «" + row.project + "», " + pl(row.from, row.to) : "") + " удалена");
    return;
  }
  if (action === "add") {
    const project = String(payload.project || "").trim();
    const from = String(payload.from || "");
    const to = String(payload.to || "");
    if (!project || !from || !to) return;
    if (to < from) { alert("Дата «по» раньше даты «с»"); return; }
    const entry = { id: uid(), project, from, to, fact: num(payload.fact) };
    S.fot.push(entry);
    fFot.ym = fotMonth(entry);
    save();
    refresh();
    return;
  }
  if (action === "staff") { if (payload.id) openStaff(payload.id); }
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "fot") return;
  if (typeof refresh === "function") refresh();
});

const payrollScreen = VIEWS.fot;
VIEWS.fot = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "fot";
    app.innerHTML = '<div id="ws-fot-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  payrollScreen();
};
