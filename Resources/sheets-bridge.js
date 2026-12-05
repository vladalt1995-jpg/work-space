/* Stripe sheets screen. Links still open through a[data-sid], so the shared
   tab and lastOpen stay on the existing document listener. */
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

const sheetsUi = { id: "" };

function sheetWhen(stamp) {
  const date = new Date(stamp);
  if (!stamp || !Number.isFinite(date.getTime())) return "";
  return date.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function sheetRow(sheet) {
  return {
    id: sheet.id,
    name: sheet.name || "",
    project: sheet.project || "",
    projectLabel: sheet.project || "Без проекта",
    url: sheet.url || "",
    opened: sheetWhen(sheet.lastOpen),
  };
}

function sheetNormalize(url) {
  const value = String(url || "").trim();
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : "https://" + value;
}

window.workSpaceSheetsSnapshot = () => {
  const query = String(fC.sq || "");
  const needle = query.toLowerCase();
  const list = S.sheets.filter(sheet => (String(sheet.name || "") + " " + String(sheet.project || "")).toLowerCase().includes(needle));
  const groups = {};
  for (const sheet of list) {
    const key = sheet.project || "Без проекта";
    (groups[key] = groups[key] || []).push(sheet);
  }
  const rows = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0])).flatMap(([, items]) => items.map(sheetRow));
  const selected = S.sheets.find(sheet => sheet.id === sheetsUi.id) || null;
  return {
    q: query,
    total: S.sheets.length,
    shown: list.length,
    projects: typeof projects === "function" ? projects() : [],
    recent: list.filter(sheet => sheet.lastOpen).sort((a, b) => b.lastOpen - a.lastOpen).slice(0, 4).map(sheetRow),
    rows,
    selected: selected ? sheetRow(selected) : null,
    emptyTitle: "Пока нет таблиц",
    emptyText: "Добавьте ссылку на первую Google Таблицу выше. Она откроется в одной и той же вкладке, и Chrome не будет копить десятки тяжёлых страниц.",
  };
};

window.workSpaceSheetsAct = (action, payload = {}) => {
  if (action === "query") { fC.sq = String(payload.q ?? ""); typed("#sq"); return; }
  if (action === "select") {
    sheetsUi.id = String(payload.id || "");
    window.dispatchEvent(new CustomEvent("work-space-screen"));
    return;
  }
  if (action === "add") {
    const url = sheetNormalize(payload.url);
    const name = String(payload.name || "").trim();
    if (!url || !name) return;
    const sheet = { id: uid(), name, project: String(payload.project || "").trim(), url };
    S.sheets.push(sheet);
    sheetsUi.id = sheet.id;
    save();
    refresh();
    return;
  }
  if (action === "save") {
    const sheet = S.sheets.find(item => item.id === payload.id);
    const url = sheetNormalize(payload.url);
    const name = String(payload.name || "").trim();
    if (!sheet || !url || !name) return;
    sheet.name = name;
    sheet.project = String(payload.project || "").trim();
    sheet.url = url;
    save();
    refresh();
    return;
  }
  if (action === "delete") {
    const sheet = S.sheets.find(item => item.id === payload.id);
    if (sheetsUi.id === payload.id) sheetsUi.id = "";
    delUndo("sheets", payload.id, "Ссылка «" + ((sheet && sheet.name) || "") + "» удалена");
  }
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "sheets") return;
  if (typeof refresh === "function") refresh();
});

const sheetsScreen = VIEWS.sheets;
VIEWS.sheets = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "sheets";
    app.innerHTML = '<div id="ws-sheets-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  sheetsScreen();
};
