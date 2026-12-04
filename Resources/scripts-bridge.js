/* Stripe scripts screen. Copy, photos and the editor stay on the existing functions.
   The editor itself remains #scdlg. */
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

function scriptCard(script) {
  const photos = mediaOf(script);
  return {
    id: script.id,
    title: script.title || "Без названия",
    project: script.project || "",
    stage: script.stage || "",
    stageColor: script.stage && typeof STC !== "undefined" ? (STC[script.stage] || "") : "",
    text: script.text || "",
    pinned: !!script.pinned,
    photoCount: photos.length,
    extra: Math.max(0, photos.length - 4),
    photos: photos.slice(0, 4).map(item => ({ id: item.id, src: item.data || "" })),
  };
}

window.workSpaceScriptsSnapshot = () => {
  const query = String(fSc.q || "");
  const needle = query.toLowerCase();
  const pool = S.scripts.filter(script => !needle || [script.title, script.text, script.project].join(" ").toLowerCase().includes(needle));
  const matchesProject = script => fSc.proj === "*" || (fSc.proj === "" ? !script.project : script.project === fSc.proj);
  const matchesStage = script => !fSc.stage || !script.stage || script.stage === fSc.stage;
  const list = pool.filter(script => matchesProject(script) && matchesStage(script)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.lastUsed || 0) - (a.lastUsed || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  const names = [...new Set([...(typeof projects === "function" ? projects() : []), ...S.scripts.map(script => script.project).filter(Boolean)])].sort();
  const bytes = mediaBytes();
  const heavy = bytes > 8 * 1048576 || (fsState !== "ok" && bytes > 3 * 1048576);
  return {
    q: query,
    project: fSc.proj,
    stage: fSc.stage || "",
    stages: typeof STAGES !== "undefined" ? STAGES.slice() : [],
    canShare: typeof canShareFiles === "function" && canShareFiles(),
    chips: [
      { value: "*", label: "Все склады", count: pool.length },
      { value: "", label: "Общие", count: pool.filter(script => !script.project).length },
      ...names.map(name => ({ value: name, label: name, count: pool.filter(script => script.project === name).length })),
    ],
    scripts: list.map(scriptCard),
    emptyKind: !S.scripts.length ? "none" : list.length ? "" : "filter",
    library: {
      count: S.media.length,
      size: mbs(bytes),
      warning: heavy ? (fsState !== "ok" ? "Хранилище браузера ограничено примерно 5 МБ — подключите файл данных" : "Много фото: файл данных станет тяжёлым") : "",
      unused: S.media.some(item => !mediaUse(item.id)),
      items: S.media.map(item => ({
        id: item.id,
        name: item.name || "",
        src: item.data || "",
        use: mediaUse(item.id) ? "в " + mediaUse(item.id) : "не используется",
      })),
    },
  };
};

window.workSpaceScriptsAct = async (action, payload = {}) => {
  const script = () => S.scripts.find(item => item.id === payload.id);
  if (action === "query") { fSc.q = String(payload.q ?? ""); typed("#scq"); return; }
  if (action === "stage") { fSc.stage = String(payload.stage ?? ""); refresh(); return; }
  if (action === "project") { fSc.proj = payload.project == null ? "*" : String(payload.project); refresh(); return; }
  if (action === "new") { newScript(); return; }
  if (action === "seed") {
    for (const [title, stage, text] of SC_SEEDS) S.scripts.push({ id: uid(), title, project: "", stage, text, photos: [], pinned: false, lastUsed: 0 });
    save();
    refresh();
    toast("Добавлены примеры: отредактируйте под свои склады");
    return;
  }
  if (action === "edit") { if (payload.id) openScript(payload.id); return; }
  if (action === "pin") { const row = script(); if (row) { row.pinned = !row.pinned; save(); refresh(); } return; }
  if (action === "copyText") { const row = script(); if (row) await copyScriptText(row); return; }
  if (action === "copyPhotos") { const row = script(); if (row) await copyPhotos(row); return; }
  if (action === "download") { const row = script(); if (row) await downloadAll(row); return; }
  if (action === "share") { const row = script(); if (row) await sharePhotos(row); return; }
  if (action === "photo") { if (payload.id) showPhoto(payload.id); return; }
  if (action === "deleteMedia") {
    const id = String(payload.id || "");
    const used = mediaUse(id);
    if (used && !confirm("Фото прикреплено к скриптам: " + used + ". Удалить везде?")) return;
    S.scripts.forEach(row => { row.photos = (row.photos || []).filter(item => item !== id); });
    S.media = S.media.filter(item => item.id !== id);
    save();
    refresh();
    return;
  }
  if (action === "clean") {
    const count = S.media.filter(item => !mediaUse(item.id)).length;
    if (!confirm("Удалить неиспользуемые фото: " + count + "?")) return;
    S.media = S.media.filter(item => mediaUse(item.id));
    save();
    refresh();
  }
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "scripts") return;
  if (typeof refresh === "function") refresh();
});

const scriptsScreen = VIEWS.scripts;
VIEWS.scripts = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "scripts";
    app.innerHTML = '<div id="ws-scripts-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  scriptsScreen();
};
