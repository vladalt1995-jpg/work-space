/* Stripe shell glue. The interface choice is kept by macOS for this Mac only: the workspace
   WebKit store does not outlive the app, and the choice must not travel with the shared base. */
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

/* Classic sections hang their handlers on #app itself (app.onclick = …) and a stripe screen only
   replaces what is inside. Dropped here, so a classic handler never runs next to an island. */
function shellReleaseApp(app) {
  app.onclick = null;
  app.onchange = null;
}

/* Puts the root of a stripe screen into #app and lets the React bundle mount it.
   With keep, a root that is already mounted stays: the island re-reads its snapshot on
   "work-space-screen", so focus, scroll and open blocks survive a refresh(). Only screens
   that do not rely on a remount to clear a form may ask for it. */
window.workSpaceIslandHost = (screen, id, keep = false) => {
  const app = $("#app");
  shellReleaseApp(app);
  app.dataset.screen = screen;
  const root = document.getElementById(id);
  if (keep && root && root.parentElement === app && root.dataset.react === "1") {
    // The legacy render() adds a fresh page head right after this call; the previous one goes.
    for (const node of [...app.children]) if (node !== root) node.remove();
    window.dispatchEvent(new CustomEvent("work-space-screen"));
    return;
  }
  app.innerHTML = '<div id="' + id + '"></div>';
  window.workSpacePaint?.();
};

const SHELL_DESIGN_KEY = "workspace.designSystem", SHELL_SCHEME_KEY = "workspace.colorScheme";
const shellDesigns = ["classic", "stripe"], shellSchemes = ["light", "dark"];

function shellStored(key, allowed) {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value) ? value : "";
  } catch (error) {
    return "";
  }
}

/* Fills in only what this session has not chosen yet, then marks the document to match. */
function shellAdopt(saved) {
  let filled = false;
  try {
    if (saved && shellDesigns.includes(saved.design) && !shellStored(SHELL_DESIGN_KEY, shellDesigns)) { localStorage.setItem(SHELL_DESIGN_KEY, saved.design); filled = true; }
    if (saved && shellSchemes.includes(saved.scheme) && !shellStored(SHELL_SCHEME_KEY, shellSchemes)) { localStorage.setItem(SHELL_SCHEME_KEY, saved.scheme); filled = true; }
  } catch (error) {
    return;
  }
  if (!filled) return;
  const root = document.documentElement;
  if (window.workSpaceStripeDesign()) {
    root.dataset.design = "stripe";
    root.dataset.scheme = shellStored(SHELL_SCHEME_KEY, shellSchemes) || "light";
  } else {
    root.dataset.design = "classic";
    delete root.dataset.scheme;
  }
}

function shellSave(choice) {
  try { nativeBridge("designSave", choice).catch(() => {}); } catch (error) { /* no native host */ }
}

window.workSpaceBridge = {
  setDesignSystem(id) { shellSave({ design: id }); },
  setColorScheme(scheme) { shellSave({ scheme }); },
};

const shellInit = init;
init = async () => {
  try { shellAdopt(await nativeBridge("designSettings")); } catch (error) { /* keep what the session has */ }
  return shellInit();
};

/* The native top bar follows the stripe shell; classic keeps its own palette. */
function chromePalette() {
  if (!window.workSpaceStripeDesign()) return curPal();
  return shellStored(SHELL_SCHEME_KEY, shellSchemes) === "dark" ? "stripe-dark" : "stripe-light";
}

window.addEventListener("workspace-settings", event => {
  const detail = event.detail || {};
  if (!shellDesigns.includes(detail.design) && !shellSchemes.includes(detail.scheme)) return;
  if (typeof nativeReady === "undefined" || !nativeReady) return;
  try { nativeBridge("appearance", { palette: chromePalette() }).catch(() => {}); } catch (error) { /* no native host */ }
});
