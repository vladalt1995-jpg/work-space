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
import { MotionScopeProvider } from "./stripe/motion/primitives";
import { applyAttributes } from "./stripe/theme/DesignSystemProvider";
import { readDesignSync, readSchemeSync } from "./stripe/theme/storage";
import { StripeChat, StripeCloud, StripeDocumentsCard, StripeDocumentsSettings, StripeScripts, StripeUpdates } from "./stripe/screens";

type PerfWindow = Window & { workSpacePerf?: { mount?: (id: string, ms: number) => void } };

const roots = new Map<HTMLElement, Root>();
/** Ids of hosts dropped in this task. The same id coming back at once is a redraw, not a new screen. */
const dropped = new Set<string>();

function unmountDetachedRoots(): void {
  for (const [node, root] of roots) {
    if (node.isConnected) continue;
    root.unmount();
    roots.delete(node);
    if (!node.id) continue;
    if (!dropped.size) queueMicrotask(() => dropped.clear());
    dropped.add(node.id);
  }
}

function show(node: HTMLElement, element: ReactNode): void {
  let root = roots.get(node);
  if (!root) {
    root = createRoot(node);
    roots.set(node, root);
  }
  const scope = { host: node.id, settled: !!node.id && dropped.has(node.id) };
  const started = performance.now();
  flushSync(() => {
    root.render(<MotionScopeProvider value={scope}>{element}</MotionScopeProvider>);
  });
  // Performance journal: a root id or an island kind, never anything from the data.
  (window as PerfWindow).workSpacePerf?.mount?.(node.id || node.dataset.reactIsland || "island", performance.now() - started);
}

function showScreen(id: string, classic: () => ReactNode, stripe: () => ReactNode): void {
  const host = document.getElementById(id);
  if (!host || host.dataset.react) return;
  host.dataset.react = "1";
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) host.dataset.reduce = "1";
  show(host, <Island classic={classic()} stripe={stripe()} />);
}

const none = () => null;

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
  showScreen("ws-fot-root", () => <FotRead />, () => <FotScreen />);
  showScreen("ws-today-root", none, () => <TodayScreen />);
  showScreen("ws-cands-root", none, () => <CandidatesScreen />);
  showScreen("ws-tasks-root", none, () => <TasksScreen />);
  showScreen("ws-staff-root", none, () => <StaffScreen />);
  showScreen("ws-sheets-root", none, () => <SheetsScreen />);
  showScreen("ws-scripts-root", none, () => <ScriptsScreen />);
  showScreen("ws-stats-root", none, () => <StatsScreen />);
  showScreen("ws-settings-frame", none, () => <SettingsScreen />);
  showScreen("ws-leads-root", none, () => <LeadsScreen />);
  showScreen("ws-docs-root", none, () => <DocsDialog />);
}

// The shell is styled by html[data-design]. Set it before the first island mounts, so a
// stored stripe choice does not show the classic frosted shell until a screen is drawn.
applyAttributes(readDesignSync(), readSchemeSync());
(window as Window & { workSpacePaint?: () => void }).workSpacePaint = paint;
paint();
const root = document.documentElement;
if (root) {
  const observer = new MutationObserver(() => {
    paint();
  });
  observer.observe(root, { childList: true, subtree: true });
}
