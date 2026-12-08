// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const source = readFileSync(join(appRoot, "Resources/perf-journal.js"), "utf8");

type PerfEvent = { name: string; ms?: number; n?: number; max?: number };
type Call = { action: string; extra: Record<string, unknown> };
type Journal = {
  init: () => Promise<unknown>;
  render: (animated?: boolean) => unknown;
  saveNow: () => Promise<unknown>;
  cloudSync: (manual?: boolean) => Promise<unknown>;
  setTab: (name: string) => void;
  settings: () => void;
  PerfLog: {
    event: (name: unknown, ms: unknown) => void;
    tally: (name: unknown, ms: unknown) => void;
    set: (enabled: unknown) => void;
    send: () => void;
    enabled: () => boolean;
  };
  calls: Call[];
  batches: () => PerfEvent[][];
  events: () => PerfEvent[];
};

let now = 0;
const spend = (ms: number) => { now += ms; };
const listeners: [EventTarget, string, EventListenerOrEventListenerObject][] = [];
const secrets = ["Иванов Иван", "+79991234567", "770123456789", "6392533.92", "Здравствуйте"];

/** Runs the legacy file the way the page does: one script scope with the globals it expects. */
function load(options: { enabled?: unknown; reply?: (action: string, extra: Record<string, unknown>) => unknown } = {}): Journal {
  const calls: Call[] = [];
  let enabled = options.enabled === undefined ? true : options.enabled;
  const nativeBridge = (action: string, extra: Record<string, unknown> = {}) => {
    calls.push({ action, extra });
    if (options.reply) return Promise.resolve(options.reply(action, extra));
    if (action === "perfJournal") {
      if (typeof extra.enabled === "boolean") enabled = extra.enabled;
      return Promise.resolve(typeof enabled === "boolean" ? { enabled, bytes: 123456, path: "~/Library/Application Support/Work Space 1.0/Logs/performance.log" } : { ok: true });
    }
    return Promise.resolve({ ok: true });
  };
  const legacy = {
    init: async () => { spend(40); return "ready"; },
    render: (animated = false) => { spend(animated ? 12 : 2); return animated; },
    saveNow: async () => { spend(7); },
    cloudSync: async () => { spend(320); return "synced"; },
    views: { settings: () => { document.body.innerHTML = '<div class="settings-grid"></div>'; } },
  };
  for (const target of [document, window] as EventTarget[]) {
    const add = target.addEventListener.bind(target);
    target.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, extra?: boolean | AddEventListenerOptions) => {
      listeners.push([target, type, listener]);
      add(type, listener, extra);
    }) as typeof target.addEventListener;
  }
  const run = new Function("init", "nativeBridge", "render", "saveNow", "cloudSync", "VIEWS", "tab",
    source + "\nreturn { init: () => init(), render: (a) => render(a), saveNow: () => saveNow(), cloudSync: (m) => cloudSync(m), setTab: (name) => { tab = name; }, settings: () => VIEWS.settings(), PerfLog };");
  const journal = run(legacy.init, nativeBridge, legacy.render, legacy.saveNow, legacy.cloudSync, legacy.views, "today") as Omit<Journal, "calls" | "batches" | "events">;
  const batches = () => calls.filter((call) => call.action === "perfLog").map((call) => call.extra.events as PerfEvent[]);
  return { ...journal, calls, batches, events: () => batches().flat() };
}

beforeEach(() => {
  now = 1000;
  vi.useFakeTimers();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  document.body.innerHTML = "";
});

afterEach(() => {
  for (const [target, type, listener] of listeners.splice(0)) target.removeEventListener(type, listener, true);
  for (const key of Object.keys(window)) if (/^workSpace/.test(key)) delete (window as unknown as Record<string, unknown>)[key];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("performance journal on the page", () => {
  it("measures the start, a navigation and a refresh by section name and sends them in one batch", async () => {
    const journal = load();
    expect(await journal.init()).toBe("ready");
    expect(journal.render(true)).toBe(true);
    journal.setTab("tasks");
    for (let index = 0; index < 3; index += 1) journal.render(false);
    expect(journal.batches()).toEqual([]);
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.batches().length).toBe(1);
    expect(journal.events()).toEqual([
      { name: "page.ready", ms: 1040 },
      { name: "nav.today", ms: 12 },
      { name: "refresh.tasks", ms: 6, n: 3, max: 2 },
    ]);
  });

  it("gives a slow operation its own line next to the totals", async () => {
    const journal = load();
    await journal.init();
    (window as unknown as { workSpacePerf: { mount: (id: string, ms: number) => void } }).workSpacePerf.mount("ws-today-root", 8);
    (window as unknown as { workSpacePerf: { mount: (id: string, ms: number) => void } }).workSpacePerf.mount("ws-today-root", 130);
    await journal.saveNow();
    expect(await journal.cloudSync(true)).toBe("synced");
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.events().filter((event) => event.name !== "page.ready")).toEqual([
      { name: "island.ws-today-root", ms: 130 },
      { name: "cloud.sync", ms: 320 },
      { name: "island.ws-today-root", ms: 138, n: 2, max: 130 },
      { name: "page.save", ms: 7, n: 1, max: 7 },
      { name: "cloud.sync", ms: 320, n: 1, max: 320 },
    ]);
  });

  it("times snapshots without touching what they return or throw, and nothing from them reaches the journal", async () => {
    const page = window as unknown as Record<string, (...args: unknown[]) => unknown>;
    const person = { name: secrets[0], phone: secrets[1], inn: secrets[2], fot: secrets[3], note: secrets[4] };
    page.workSpaceTodaySnapshot = () => { spend(4); return person; };
    page.workSpaceCardSnapshot = (id) => { spend(70); return { id, ...person }; };
    page.workSpaceFotSnapshot = () => { spend(1); throw new Error(secrets[3]); };
    page.workSpaceOpenCard = () => "not a snapshot";
    const openCard = page.workSpaceOpenCard;
    const journal = load();
    await journal.init();
    expect(page.workSpaceTodaySnapshot()).toBe(person);
    expect(page.workSpaceCardSnapshot(secrets[0])).toEqual({ id: secrets[0], ...person });
    expect(() => page.workSpaceFotSnapshot()).toThrow(secrets[3]);
    expect(page.workSpaceOpenCard).toBe(openCard);
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.events().map((event) => event.name).sort()).toEqual(["page.ready", "snapshot.Card", "snapshot.Card", "snapshot.Fot", "snapshot.Today"]);
    const sent = JSON.stringify(journal.calls);
    for (const secret of secrets) expect(sent).not.toContain(secret);
    for (const event of journal.events()) {
      expect(event.name).toMatch(/^[A-Za-z][A-Za-z.-]{0,47}$/);
      expect(Object.keys(event).filter((key) => !["name", "ms", "n", "max"].includes(key))).toEqual([]);
      for (const key of ["ms", "n", "max"] as const) if (key in event) expect(typeof event[key]).toBe("number");
    }
  });

  it("drops a name that is not letters, dots and dashes, and a value that is not a duration", async () => {
    const journal = load();
    await journal.init();
    for (const name of [secrets[0], secrets[1], "nav.c1", "nav today", "", ".nav", 42, null, "a".repeat(49)]) {
      journal.PerfLog.event(name, 5);
      journal.PerfLog.tally(name, 5);
    }
    for (const ms of [Number.NaN, Number.POSITIVE_INFINITY, -1, "5", null, undefined]) {
      journal.PerfLog.event("nav.today", ms);
      journal.PerfLog.tally("refresh.today", ms);
    }
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.events()).toEqual([{ name: "page.ready", ms: 1040 }]);
  });

  it("sends nothing when the journal is switched off or the host does not know it", async () => {
    for (const enabled of [false, "unknown"]) {
      const journal = load({ enabled });
      await journal.init();
      journal.render(true);
      journal.render(false);
      await journal.saveNow();
      await vi.advanceTimersByTimeAsync(30000);
      expect(journal.PerfLog.enabled()).toBe(false);
      expect(journal.calls.map((call) => call.action)).toEqual(["perfJournal"]);
    }
  });

  it("sends early when many events pile up and never more than 200 in a message", async () => {
    const journal = load();
    await journal.init();
    await vi.advanceTimersByTimeAsync(10000);
    for (let index = 0; index < 39; index += 1) journal.PerfLog.event("nav.today", 60);
    expect(journal.batches().length).toBe(1);
    journal.PerfLog.event("nav.today", 60);
    expect(journal.batches().length).toBe(2);
    expect(journal.batches()[1].length).toBe(40);

    const held = load({ reply: () => new Promise(() => undefined) });
    void held.init();
    for (let index = 0; index < 500; index += 1) held.PerfLog.event("nav.today", 60);
    held.PerfLog.set(true);
    held.PerfLog.send();
    expect(held.batches().length).toBe(1);
    expect(held.batches()[0].length).toBe(200);
  });

  it("writes what is pending when the page is hidden", async () => {
    const journal = load();
    await journal.init();
    await vi.advanceTimersByTimeAsync(10000);
    journal.render(false);
    expect(journal.batches().length).toBe(1);
    window.dispatchEvent(new Event("pagehide"));
    expect(journal.batches().length).toBe(2);
    expect(journal.batches()[1]).toEqual([{ name: "refresh.today", ms: 2, n: 1, max: 2 }]);
  });

  it("counts slow frames only for a moment after input, and a hidden page does not count as a freeze", async () => {
    let queued: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { queued.push(callback); return queued.length; });
    const tick = (ms: number) => { spend(ms); const run = queued; queued = []; for (const callback of run) callback(now); };
    const journal = load();
    await journal.init();
    expect(queued.length).toBe(0);

    document.dispatchEvent(new Event("pointerdown"));
    expect(queued.length).toBe(1);
    tick(16); tick(16); tick(70); tick(16); tick(260); tick(16);
    document.dispatchEvent(new Event("visibilitychange"));
    tick(5000);
    expect(queued.length).toBe(0);
    tick(16);
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.events().filter((event) => event.name.startsWith("frame."))).toEqual([
      { name: "frame.long", ms: 260 },
      { name: "frame.slow", ms: 70, n: 1, max: 70 },
    ]);
    vi.unstubAllGlobals();
  });

  it("counts a stall that began after input and ended past the watched moment, then stops", async () => {
    let queued: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { queued.push(callback); return queued.length; });
    const tick = (ms: number) => { spend(ms); const run = queued; queued = []; for (const callback of run) callback(now); };
    const journal = load();
    await journal.init();

    document.dispatchEvent(new Event("keydown"));
    for (let count = 0; count < 89; count += 1) tick(16);
    // 1424 ms after the key: still watched. The next frame comes 300 ms later, past the 1500 ms mark.
    tick(300);
    expect(queued.length).toBe(0);
    // An idle page: no loop, so a later pause is nobody's stall.
    spend(8000);
    document.dispatchEvent(new Event("keydown"));
    tick(16); tick(16);
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.events().filter((event) => event.name.startsWith("frame."))).toEqual([
      { name: "frame.long", ms: 300 },
    ]);
    vi.unstubAllGlobals();
  });
});

describe("performance journal in Settings", () => {
  const card = () => document.querySelector(".settings-grid > section:last-child") as HTMLElement;

  it("shows the state, where the file is, and reveals it in Finder", async () => {
    const journal = load();
    journal.settings();
    expect(card().querySelector("h2")?.textContent).toBe("Журнал производительности");
    expect(card().textContent).toContain("Имён, телефонов, текстов и сумм в журнале нет");
    await vi.advanceTimersByTimeAsync(0);
    expect(card().querySelector("[data-perf-state]")?.textContent).toBe("Журнал включён · 121 КБ · ~/Library/Application Support/Work Space 1.0/Logs/performance.log");
    const toggle = card().querySelector("[data-perf-enabled]") as HTMLInputElement;
    expect(toggle.disabled).toBe(false);
    expect(toggle.checked).toBe(true);
    (card().querySelector("[data-perf-reveal]") as HTMLButtonElement).click();
    expect(journal.calls.map((call) => call.action)).toEqual(["perfJournal", "perfReveal"]);
  });

  it("switches the journal off and on from the checkbox", async () => {
    const journal = load();
    await journal.init();
    journal.settings();
    await vi.advanceTimersByTimeAsync(0);
    const toggle = card().querySelector("[data-perf-enabled]") as HTMLInputElement;
    journal.render(false);
    toggle.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(journal.calls.filter((call) => call.action === "perfJournal").at(-1)?.extra).toEqual({ enabled: false });
    expect(card().querySelector("[data-perf-state]")?.textContent).toBe("Журнал выключен. Новые записи не добавляются.");
    expect(journal.PerfLog.enabled()).toBe(false);
    const sentBefore = journal.batches().length;
    journal.render(true);
    await vi.advanceTimersByTimeAsync(30000);
    expect(journal.batches().length).toBe(sentBefore);

    toggle.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(journal.PerfLog.enabled()).toBe(true);
    journal.render(true);
    await vi.advanceTimersByTimeAsync(10000);
    expect(journal.batches().at(-1)).toEqual([{ name: "nav.today", ms: 12 }]);
  });

  it("says so when the host has no journal", async () => {
    const journal = load({ enabled: "unknown" });
    journal.settings();
    await vi.advanceTimersByTimeAsync(0);
    expect(card().querySelector("[data-perf-state]")?.textContent).toBe("Журнал недоступен в этой сборке.");
    expect((card().querySelector("[data-perf-enabled]") as HTMLInputElement).disabled).toBe(true);
    expect(journal.calls.map((call) => call.action)).toEqual(["perfJournal"]);
  });
});
