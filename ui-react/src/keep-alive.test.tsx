// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { DESIGN_STORAGE_KEY } from "./stripe/theme/types";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const glue = readFileSync(join(appRoot, "Resources/stripe-shell.js"), "utf8");

type Lead = { id: string; name: string; headcount: number; open: boolean };
type Page = Window & {
  workSpaceIslandHost?: (screen: string, id: string, keep?: boolean) => void;
  workSpaceLeadsSnapshot?: () => unknown;
  workSpaceLeadsAct?: (action: string, payload?: Record<string, unknown>) => void;
};

const settled = (check: () => void) => vi.waitFor(check, { timeout: 2000, interval: 10 });

describe("refresh without rebuilding the island", () => {
  it("keeps the leads screen, its focus and its typing while the data changes", async () => {
    const page = window as Page;
    const projects: Lead[] = [{ id: "p1", name: "Склад", headcount: 2, open: true }];
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    document.body.innerHTML = '<div id="app"></div>';
    const app = document.getElementById("app") as HTMLElement;
    new Function("init", "nativeBridge", "curPal", "nativeReady", "$", glue)(async () => undefined, () => Promise.resolve({}), () => "graphite", true, (selector: string) => document.querySelector(selector));
    await import("./main");

    // The legacy render(): the screen bridge runs, then a fresh page head goes in front.
    const render = () => {
      page.workSpaceIslandHost?.("leads", "ws-leads-root", true);
      app.insertAdjacentHTML("afterbegin", `<header class="phead">Открытых проектов: ${projects.length}</header>`);
    };
    page.workSpaceLeadsSnapshot = () => ({ projects: projects.map((item) => ({ ...item })), openCount: projects.length, closedCount: 0, headcount: projects.reduce((sum, item) => sum + item.headcount, 0) });
    page.workSpaceLeadsAct = (action, payload = {}) => {
      if (action !== "add" || !String(payload.name || "").trim()) return;
      projects.push({ id: "p" + (projects.length + 1), name: String(payload.name), headcount: Number(payload.headcount) || 0, open: true });
      render();
    };

    render();
    const root = document.getElementById("ws-leads-root") as HTMLElement;
    const firstRow = root.querySelector("tbody tr") as HTMLElement;
    const name = root.querySelector("#lead-name") as HTMLInputElement;
    const count = root.querySelector("#lead-count") as HTMLInputElement;
    expect(root.dataset.react).toBe("1");
    expect(firstRow.textContent).toContain("Склад");

    // A refresh from elsewhere: same nodes, the half-typed name and the focus stay.
    name.value = "Новый";
    name.focus();
    projects[0].headcount = 5;
    render();
    await settled(() => expect(root.textContent).toContain("Людей в открытых5"));
    expect(document.getElementById("ws-leads-root")).toBe(root);
    expect(root.querySelector("tbody tr")).toBe(firstRow);
    expect(root.querySelector("#lead-name")).toBe(name);
    expect(name.value).toBe("Новый");
    expect(document.activeElement).toBe(name);
    // The count came from elsewhere (cloud sync, import): the field shows it, not the number it was mounted with.
    const people = root.querySelector("[data-lead-count='p1']") as HTMLInputElement;
    await settled(() => expect(people.value).toBe("5"));
    // A field the person is typing in keeps what they typed until they finish.
    people.focus();
    people.value = "9";
    projects[0].headcount = 3;
    render();
    await settled(() => expect(root.textContent).toContain("Людей в открытых3"));
    expect(root.querySelector("[data-lead-count='p1']")).toBe(people);
    expect(people.value).toBe("9");
    // Leaving the field shows the count that arrived meanwhile: the field and the total agree.
    name.focus();
    await settled(() => expect(people.value).toBe("3"));
    projects[0].headcount = 5;
    render();
    await settled(() => expect(people.value).toBe("5"));
    expect(app.querySelectorAll(":scope > .phead").length).toBe(1);
    expect(app.firstElementChild?.textContent).toBe("Открытых проектов: 1");

    // Adding a project: the list grows, and the form is cleared by the screen itself.
    name.value = "Склад Б";
    count.value = "4";
    (root.querySelector("button.ds-primary") as HTMLButtonElement).click();
    await settled(() => expect(root.querySelectorAll("tbody tr").length).toBe(2));
    expect(projects.map((item) => item.name)).toEqual(["Склад", "Склад Б"]);
    expect(root.querySelector("tbody tr")).toBe(firstRow);
    await settled(() => expect(name.value).toBe(""));
    expect(count.value).toBe("1");
    expect(app.querySelectorAll(":scope > .phead").length).toBe(1);

    // An empty name adds nothing and leaves the typed count alone.
    count.value = "7";
    (root.querySelector("button.ds-primary") as HTMLButtonElement).click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(projects.length).toBe(2);
    expect(count.value).toBe("7");
  });
});
