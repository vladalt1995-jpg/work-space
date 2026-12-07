// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DESIGN_STORAGE_KEY } from "./stripe/theme/types";

type Page = Window & { workSpacePaint?: () => void; workSpaceLeadsSnapshot?: () => unknown };

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const firstKpi = () => document.querySelector<HTMLElement>("#ws-leads-root .ds-kpi");

describe("island mount", () => {
  it("lets a new screen rise once and keeps a refresh() redraw still", async () => {
    const page = window as Page;
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    page.workSpaceLeadsSnapshot = () => ({ projects: [{ id: "p1", name: "Склад", headcount: 2, open: true }], openCount: 1, closedCount: 0, headcount: 2 });
    document.body.innerHTML = '<div id="app"><div id="ws-leads-root"></div></div>';
    const app = document.getElementById("app") as HTMLElement;

    await import("./main");
    expect(document.documentElement.dataset.design).toBe("stripe");
    expect(firstKpi()?.textContent).toContain("Открыто");
    expect(firstKpi()?.style.opacity).toBe("0");
    await tick();

    // The legacy refresh(): the bridge replaces the host and paints at once.
    app.innerHTML = '<div id="ws-leads-root"></div>';
    page.workSpacePaint?.();
    expect(firstKpi()?.textContent).toContain("Открыто");
    expect(firstKpi()?.style.opacity).not.toBe("0");
    await tick();

    // Leaving the tab and coming back is a new entry.
    app.innerHTML = '<div id="ws-stats-root"></div>';
    page.workSpacePaint?.();
    await tick();
    app.innerHTML = '<div id="ws-leads-root"></div>';
    page.workSpacePaint?.();
    expect(firstKpi()?.style.opacity).toBe("0");
  });
});
