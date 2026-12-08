// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { DesignSettings } from "../stripe/gate";
import { DESIGN_STORAGE_KEY, SCHEME_STORAGE_KEY } from "../stripe/theme/types";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const source = readFileSync(join(appRoot, "Resources/stripe-shell.js"), "utf8");

type Call = { action: string; extra: Record<string, unknown> };
type Shell = { init: () => Promise<string>; chromePalette: () => string; calls: Call[]; order: string[] };

const listeners: EventListener[] = [];

/** Runs the legacy file the way the page does: one script scope with the globals it expects. */
function load(saved: unknown, options: { fail?: boolean; palette?: string; ready?: boolean } = {}): Shell {
  const calls: Call[] = [];
  const order: string[] = [];
  const nativeBridge = (action: string, extra: Record<string, unknown> = {}) => {
    calls.push({ action, extra });
    order.push("bridge:" + action);
    if (options.fail) return Promise.reject(new Error("no host"));
    return Promise.resolve(action === "designSettings" ? saved : { ok: true });
  };
  const legacyInit = async () => { order.push("legacy-init"); return "ready"; };
  const run = new Function("init", "nativeBridge", "curPal", "nativeReady", source + "\nreturn { init, chromePalette };");
  const add = window.addEventListener.bind(window);
  window.addEventListener = ((type: string, listener: EventListener) => {
    if (type === "workspace-settings") listeners.push(listener);
    add(type, listener);
  }) as typeof window.addEventListener;
  const { init, chromePalette } = run(legacyInit, nativeBridge, () => options.palette || "graphite", options.ready !== false) as Pick<Shell, "init" | "chromePalette">;
  window.addEventListener = add;
  return { init, chromePalette, calls, order };
}

beforeEach(() => {
  for (const listener of listeners.splice(0)) window.removeEventListener("workspace-settings", listener);
  localStorage.clear();
  document.body.innerHTML = "";
  delete document.documentElement.dataset.design;
  delete document.documentElement.dataset.scheme;
  delete window.workSpaceBridge;
  delete (window as Window & { workSpaceStripeDesign?: unknown }).workSpaceStripeDesign;
});

describe("interface choice across restarts", () => {
  it("restores the saved interface and theme before the first screen is drawn", async () => {
    const shell = load({ design: "stripe", scheme: "dark" });
    expect(await shell.init()).toBe("ready");
    expect(shell.order).toEqual(["bridge:designSettings", "legacy-init"]);
    expect(localStorage.getItem(DESIGN_STORAGE_KEY)).toBe("stripe");
    expect(localStorage.getItem(SCHEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.dataset.design).toBe("stripe");
    expect(document.documentElement.dataset.scheme).toBe("dark");
  });

  it("does not overwrite what this session already chose", async () => {
    localStorage.setItem(DESIGN_STORAGE_KEY, "classic");
    document.documentElement.dataset.design = "classic";
    const shell = load({ design: "stripe", scheme: "dark" });
    await shell.init();
    expect(localStorage.getItem(DESIGN_STORAGE_KEY)).toBe("classic");
    expect(localStorage.getItem(SCHEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.dataset.design).toBe("classic");
    expect(document.documentElement.dataset.scheme).toBeUndefined();
  });

  it("stays classic when nothing was saved, the value is unknown, or the host does not answer", async () => {
    for (const saved of [{}, null, { design: "neon", scheme: 7 }, "stripe"]) {
      const shell = load(saved);
      expect(await shell.init()).toBe("ready");
      expect(localStorage.getItem(DESIGN_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(SCHEME_STORAGE_KEY)).toBeNull();
      expect(document.documentElement.dataset.design).toBeUndefined();
    }
    const offline = load(null, { fail: true });
    expect(await offline.init()).toBe("ready");
    expect(offline.order).toEqual(["bridge:designSettings", "legacy-init"]);
    expect(localStorage.getItem(DESIGN_STORAGE_KEY)).toBeNull();
  });

  it("saves each change of the switch on this Mac and nowhere else", async () => {
    const shell = load({});
    const settings = document.createElement("div");
    document.body.append(settings);
    await act(async () => { createRoot(settings).render(<DesignSettings />); });
    const radio = (value: string) => [...settings.querySelectorAll("input")].find((input) => input.value === value) as HTMLInputElement;
    await act(async () => { radio("stripe").click(); });
    const dark = [...settings.querySelectorAll("[role='tab']")].find((tab) => tab.textContent === "Тёмная") as HTMLButtonElement;
    await act(async () => { dark.click(); });
    await act(async () => { radio("classic").click(); });
    expect(shell.calls.filter((call) => call.action === "designSave")).toEqual([
      { action: "designSave", extra: { design: "stripe" } },
      { action: "designSave", extra: { scheme: "dark" } },
      { action: "designSave", extra: { design: "classic" } },
    ]);
    expect(source).not.toMatch(/S\.cfg|save\(\)/);
  });
});

describe("native top bar palette", () => {
  const announce = (detail: Record<string, string>) => window.dispatchEvent(new CustomEvent("workspace-settings", { detail }));
  const palettes = (shell: Shell) => shell.calls.filter((call) => call.action === "appearance").map((call) => call.extra.palette);

  it("keeps the classic palette in classic and follows the stripe theme in stripe", () => {
    const shell = load({}, { palette: "amber" });
    expect(shell.chromePalette()).toBe("amber");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    expect(shell.chromePalette()).toBe("stripe-light");
    localStorage.setItem(SCHEME_STORAGE_KEY, "dark");
    expect(shell.chromePalette()).toBe("stripe-dark");
    localStorage.setItem(DESIGN_STORAGE_KEY, "classic");
    expect(shell.chromePalette()).toBe("amber");
  });

  it("tells the bar when the interface or the theme changes, and returns the classic palette on the way back", () => {
    const shell = load({}, { palette: "indigo" });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    announce({ design: "stripe" });
    localStorage.setItem(SCHEME_STORAGE_KEY, "dark");
    announce({ scheme: "dark" });
    localStorage.setItem(DESIGN_STORAGE_KEY, "classic");
    announce({ design: "classic" });
    announce({ other: "x" });
    expect(palettes(shell)).toEqual(["stripe-light", "stripe-dark", "indigo"]);
  });

  it("does not call the bar before the base is open", () => {
    const shell = load({}, { ready: false });
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    announce({ design: "stripe" });
    expect(palettes(shell)).toEqual([]);
  });
});
