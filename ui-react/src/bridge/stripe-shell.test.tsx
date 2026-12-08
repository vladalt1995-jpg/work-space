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
type Shell = { init: () => Promise<string>; calls: Call[]; order: string[] };

/** Runs the legacy file the way the page does: one script scope with the globals it expects. */
function load(saved: unknown, options: { fail?: boolean } = {}): Shell {
  const calls: Call[] = [];
  const order: string[] = [];
  const nativeBridge = (action: string, extra: Record<string, unknown> = {}) => {
    calls.push({ action, extra });
    order.push("bridge:" + action);
    if (options.fail) return Promise.reject(new Error("no host"));
    return Promise.resolve(action === "designSettings" ? saved : { ok: true });
  };
  const legacyInit = async () => { order.push("legacy-init"); return "ready"; };
  const run = new Function("init", "nativeBridge", source + "\nreturn { init };");
  const { init } = run(legacyInit, nativeBridge) as { init: () => Promise<string> };
  return { init, calls, order };
}

beforeEach(() => {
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
    expect(shell.calls).toEqual([
      { action: "designSave", extra: { design: "stripe" } },
      { action: "designSave", extra: { scheme: "dark" } },
      { action: "designSave", extra: { design: "classic" } },
    ]);
    expect(source).not.toMatch(/S\.cfg|save\(\)/);
  });
});
