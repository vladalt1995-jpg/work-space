// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { LeadsScreen, type LeadsSnapshot } from "./leads-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): LeadsSnapshot => ({
  projects: [{ id: "p1", name: "Склад", headcount: 4, open: true }],
  openCount: 1,
  closedCount: 0,
  headcount: 4,
});

describe("stripe lead generation", () => {
  it("keeps projects, headcount and the open switch on the existing store", async () => {
    const calls: { action: string; payload?: Record<string, unknown> }[] = [];
    const host = window as unknown as Window & {
      workSpaceLeadsSnapshot: () => LeadsSnapshot;
      workSpaceLeadsAct: (action: string, payload?: Record<string, unknown>) => void;
    };
    host.workSpaceLeadsSnapshot = sample;
    host.workSpaceLeadsAct = (action, payload) => calls.push({ action, payload });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<LeadsScreen />); });
    expect(root.textContent).toContain("Склад");
    expect(root.textContent).toContain("Суммы ФОТ здесь не показываются");
    const name = root.querySelector("#lead-name") as HTMLInputElement;
    const count = root.querySelector("#lead-count") as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(name, "Новый склад");
      setter?.call(count, "3");
      (root.querySelector("button") as HTMLButtonElement).click();
    });
    expect(calls).toContainEqual({ action: "add", payload: { name: "Новый склад", headcount: "3" } });
    const toggle = root.querySelector("[data-lead-open='p1']") as HTMLInputElement;
    await act(async () => { toggle.click(); });
    expect(calls).toContainEqual({ action: "open", payload: { id: "p1", open: false } });
    root.remove();
  });

  it("stays off the classic lead page until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceLeadsSnapshot: () => LeadsSnapshot };
    host.workSpaceLeadsSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<LeadsScreen />} />); });
    expect(classic.textContent).not.toContain("Открыть набор");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<LeadsScreen />} />); });
    expect(stripe.textContent).toContain("Открыть набор");
    expect(stripe.textContent).toContain("Склад");
    classic.remove();
    stripe.remove();
  });
});
