import "./styles.css";
import "./stripe/tokens.css";
import "./stripe/components/components.css";
import "./stripe/layout.css";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import type { ReactNode } from "react";
import { applyTheme } from "./design/apply-theme";
import { Gallery } from "./gallery/gallery";
import { AcceptedGrids } from "./islands/accepted-grids";
import { UpdatePanel } from "./islands/update-panel";
import { ChatColumn } from "./islands/chat-column";
import { CloudActions } from "./islands/cloud-actions";
import { DocumentsCard, DocumentsSettings } from "./islands/documents-island";
import { ScriptsIsland } from "./islands/scripts-island";
import { FotRead } from "./islands/fot-read";
import { FotScreen } from "./islands/fot-screen";
import { TodayScreen } from "./islands/today-screen";
import { CandidatesScreen } from "./islands/candidates-screen";
import { TasksScreen } from "./islands/tasks-screen";
import { StaffScreen } from "./islands/staff-screen";
import { SheetsScreen } from "./islands/sheets-screen";
import { ScriptsScreen } from "./islands/scripts-screen";
import { StatsScreen } from "./islands/stats-screen";
import { SettingsScreen } from "./islands/settings-screen";
import { LeadsScreen } from "./islands/leads-screen";
import { DocsDialog } from "./islands/docs-dialog";
import { placeGalleryHost, placeGridsHost, placeUpdateHost } from "./island/mount";
import { DesignSettings, Island } from "./stripe/gate";
import { StripeChat, StripeCloud, StripeDocumentsCard, StripeDocumentsSettings, StripeScripts, StripeUpdates } from "./stripe/screens";

const roots = new Map<HTMLElement, Root>();

function unmountDetachedRoots(): void {
  for (const [node, root] of roots) {
    if (node.isConnected) continue;
    root.unmount();
    roots.delete(node);
  }
}

function show(node: HTMLElement, element: ReactNode): void {
  let root = roots.get(node);
  if (!root) {
    root = createRoot(node);
    roots.set(node, root);
  }
  flushSync(() => {
    root.render(element);
  });
}

function paint(): void {
  unmountDetachedRoots();
  const update = placeUpdateHost(document);
  if (update) show(update, <Island classic={<UpdatePanel />} stripe={<StripeUpdates />} />);
  const gallery = placeGalleryHost(document);
  if (gallery) {
    applyTheme(gallery, "glass");
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) gallery.dataset.reduce = "1";
    show(gallery, <Gallery />);
  }
  const grids = placeGridsHost(document);
  if (grids) show(grids, <AcceptedGrids />);
  document.querySelectorAll<HTMLElement>("[data-react-island]").forEach((node) => {
    if (node.dataset.react === "1") return;
    node.dataset.react = "1";
    const kind = node.dataset.reactIsland;
    if (kind === "chat-column") show(node, <Island classic={<ChatColumn person={node.dataset.person || ""} kind={node.dataset.kind || "candidate"} />} stripe={<StripeChat person={node.dataset.person || ""} kind={node.dataset.kind || "candidate"} />} />);
    else if (kind === "scripts") show(node, <Island classic={<ScriptsIsland />} stripe={<StripeScripts />} />);
    else if (kind === "documents-card") show(node, <Island classic={<DocumentsCard person={node.dataset.person || ""} />} stripe={<StripeDocumentsCard person={node.dataset.person || ""} />} />);
    else if (kind === "documents") show(node, <Island classic={<DocumentsSettings />} stripe={<StripeDocumentsSettings />} />);
    else if (kind === "cloud") show(node, <Island classic={<CloudActions />} stripe={<StripeCloud />} />);
    else if (kind === "design-system") show(node, <DesignSettings />);
  });
  const fot = document.getElementById("ws-fot-root");
  if (fot && fot.dataset.react !== "1") {
    fot.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) fot.dataset.reduce = "1";
    show(fot, <Island classic={<FotRead />} stripe={<FotScreen />} />);
  }
  const today = document.getElementById("ws-today-root");
  if (today && !today.dataset.react) {
    today.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) today.dataset.reduce = "1";
    show(today, <Island classic={null} stripe={<TodayScreen />} />);
  }
  const candidates = document.getElementById("ws-cands-root");
  if (candidates && !candidates.dataset.react) {
    candidates.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) candidates.dataset.reduce = "1";
    show(candidates, <Island classic={null} stripe={<CandidatesScreen />} />);
  }
  const tasks = document.getElementById("ws-tasks-root");
  if (tasks && !tasks.dataset.react) {
    tasks.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) tasks.dataset.reduce = "1";
    show(tasks, <Island classic={null} stripe={<TasksScreen />} />);
  }
  const staff = document.getElementById("ws-staff-root");
  if (staff && !staff.dataset.react) {
    staff.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) staff.dataset.reduce = "1";
    show(staff, <Island classic={null} stripe={<StaffScreen />} />);
  }
  const sheets = document.getElementById("ws-sheets-root");
  if (sheets && !sheets.dataset.react) {
    sheets.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) sheets.dataset.reduce = "1";
    show(sheets, <Island classic={null} stripe={<SheetsScreen />} />);
  }
  const scripts = document.getElementById("ws-scripts-root");
  if (scripts && !scripts.dataset.react) {
    scripts.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) scripts.dataset.reduce = "1";
    show(scripts, <Island classic={null} stripe={<ScriptsScreen />} />);
  }
  const stats = document.getElementById("ws-stats-root");
  if (stats && !stats.dataset.react) {
    stats.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) stats.dataset.reduce = "1";
    show(stats, <Island classic={null} stripe={<StatsScreen />} />);
  }
  const settings = document.getElementById("ws-settings-frame");
  if (settings && !settings.dataset.react) {
    settings.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) settings.dataset.reduce = "1";
    show(settings, <Island classic={null} stripe={<SettingsScreen />} />);
  }
  const leads = document.getElementById("ws-leads-root");
  if (leads && !leads.dataset.react) {
    leads.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) leads.dataset.reduce = "1";
    show(leads, <Island classic={null} stripe={<LeadsScreen />} />);
  }
  const docs = document.getElementById("ws-docs-root");
  if (docs && !docs.dataset.react) {
    docs.dataset.react = "1";
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) docs.dataset.reduce = "1";
    show(docs, <Island classic={null} stripe={<DocsDialog />} />);
  }
}

(window as Window & { workSpacePaint?: () => void }).workSpacePaint = paint;
paint();
const root = document.documentElement;
if (root) {
  const observer = new MutationObserver(() => {
    paint();
  });
  observer.observe(root, { childList: true, subtree: true });
}
