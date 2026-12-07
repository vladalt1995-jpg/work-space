// @vitest-environment jsdom
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { LeadsScreen } from "./leads-screen";
import { TodayScreen } from "./today-screen";

/** The legacy refresh() replaces the host and expects the list right away, the way innerHTML gave it. */
function mount(element: React.ReactNode): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => root.render(element));
  return host;
}

describe("first frame of a stripe screen", () => {
  it("draws the leads from the first commit, with no empty state in between", () => {
    const reads: number[] = [];
    (window as unknown as { workSpaceLeadsSnapshot: () => unknown }).workSpaceLeadsSnapshot = () => {
      reads.push(1);
      return { projects: [{ id: "p1", name: "Склад Альфа", headcount: 3, open: true }], openCount: 1, closedCount: 0, headcount: 3 };
    };
    const host = mount(<LeadsScreen />);
    expect(host.textContent).toContain("Склад Альфа");
    expect(reads.length).toBe(1);
    host.remove();
  });

  it("draws today and the kept card from the first commit", () => {
    const page = window as unknown as {
      workSpaceTodaySnapshot: () => unknown;
      workSpaceCardSnapshot: (id: string) => unknown;
      workSpaceReactCard: string;
    };
    page.workSpaceTodaySnapshot = () => ({
      calls: [{ id: "c1", name: "Анна", project: "Склад", phone: "", status: "В работе", hint: "", forward: false, k: 1, when: "" }],
      exits: [], stale: [], mig: [], gaps: [], funnel: [],
      kpis: { calls: 1, exitsToday: 0, exitsLate: 0, mig: 0, open: 1, new14: 0 },
      tasks: { total: 1, rows: [{ id: "t1", title: "Проверить патент", candId: "" }] }, internships: [], internshipMore: 0,
    });
    page.workSpaceCardSnapshot = () => ({ id: "c1", name: "Анна", project: "Склад", status: "В работе", phone: "", hint: "Связаться", forward: [], chronology: [], tasks: [] });
    page.workSpaceReactCard = "";
    const queue = mount(<TodayScreen />);
    expect(queue.textContent).toContain("Проверить патент");
    expect(queue.textContent).not.toContain("Активных задач пока нет");
    queue.remove();

    page.workSpaceReactCard = "c1";
    const card = mount(<TodayScreen />);
    expect(card.textContent).toContain("К сегодня");
    expect(card.textContent).toContain("Связаться");
    card.remove();
    page.workSpaceReactCard = "";
  });
});
