/* Stripe settings shell. The sections, listeners and the design switch stay where they are.
   Classic still runs the previous VIEWS.settings without this wrapper. */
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

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "settings") return;
  if (typeof refresh === "function") refresh();
});

const settingsScreen = VIEWS.settings;
VIEWS.settings = () => {
  settingsScreen();
  if (!(typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign())) return;
  const app = $("#app");
  shellReleaseApp(app);
  const root = document.createElement("div");
  root.id = "ws-settings-root";
  root.className = "ws-ds";
  const frame = document.createElement("div");
  frame.id = "ws-settings-frame";
  root.append(frame);
  while (app.firstChild) root.append(app.firstChild);
  app.append(root);
  app.dataset.screen = "settings";
  window.workSpacePaint?.();
};
