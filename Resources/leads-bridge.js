/* Stripe lead generation. Projects stay in desktopLeadGen; payroll is not touched.
   Classic still runs the previous VIEWS.leads. */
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

window.workSpaceLeadsSnapshot = () => {
  const projects = RecruiterIntake.leadBox(S).projects.map(item => ({
    id: String(item.id),
    name: String(item.name || ""),
    headcount: Number(item.headcount) || 0,
    open: !!item.open,
  }));
  const open = projects.filter(item => item.open);
  return {
    projects,
    openCount: open.length,
    closedCount: projects.length - open.length,
    headcount: open.reduce((sum, item) => sum + item.headcount, 0),
  };
};

window.workSpaceLeadsAct = (action, payload = {}) => {
  const box = RecruiterIntake.leadBox(S);
  if (action === "add") {
    const name = String(payload.name || "").trim();
    if (!name) return;
    box.projects.push({ id: uid(), name, headcount: Number(payload.headcount) || 0, open: true });
    save();
    refresh();
    return;
  }
  const item = box.projects.find(project => project.id === payload.id);
  if (!item) return;
  if (action === "count") item.headcount = Number(payload.headcount) || 0;
  if (action === "open") item.open = !!payload.open;
  save();
  window.dispatchEvent(new Event("work-space-screen"));
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "leads") return;
  if (typeof refresh === "function") refresh();
});

const leadsHead = pageHead;
pageHead = () => {
  if (typeof tab !== "undefined" && tab === "leads") {
    const projects = RecruiterIntake.leadBox(S).projects;
    const open = projects.filter(item => item.open).length;
    return `<header class="phead"><div><div class="eb">Work Space</div><h2>Лидогенерация</h2><p>Открытых проектов: ${open} из ${projects.length}. Суммы ФОТ здесь не показываются.</p></div></header>`;
  }
  return leadsHead();
};

const leadsScreen = VIEWS.leads;
VIEWS.leads = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "leads";
    app.innerHTML = '<div id="ws-leads-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  leadsScreen();
};
