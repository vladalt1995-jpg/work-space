/* Performance journal, page side. Sends operation names, durations and counters to the native
   journal on this Mac. A name is built from code constants only; no value from the base is ever
   passed, and the native side drops anything that is not a clean name with numbers. */
const PerfLog = (() => {
  const SLOW = 50, LONG = 200, BATCH = 40, HOLD = 10000, LIMIT = 200, WATCH = 1500;
  const clock = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());
  const round = value => Math.round(value * 10) / 10;
  const clean = name => typeof name === "string" && /^[A-Za-z][A-Za-z.-]{0,47}$/.test(name);
  const usable = ms => typeof ms === "number" && Number.isFinite(ms) && ms >= 0;
  // Armed until the native side answers, so the first render is measured too. Nothing is sent before the answer.
  let on = true, known = false, timer = 0, events = [];
  const sums = new Map();

  function send() {
    clearTimeout(timer);
    timer = 0;
    if (!on || !known) return;
    for (const [name, sum] of sums) events.push({ name, ms: round(sum.ms), n: sum.n, max: round(sum.max) });
    sums.clear();
    if (!events.length) return;
    const batch = events.slice(-LIMIT);
    events = [];
    try { nativeBridge("perfLog", { events: batch }).catch(() => {}); } catch (error) { /* no native host */ }
  }

  function schedule() {
    if (!known) return;
    if (events.length >= BATCH) send();
    else if (!timer) timer = setTimeout(send, HOLD);
  }

  /* One line for this operation. */
  function event(name, ms) {
    if (!on || !clean(name) || !usable(ms)) return;
    if (events.length >= LIMIT) events.shift();
    events.push({ name, ms: round(ms) });
    schedule();
  }

  /* Frequent operations: one line per batch with the count, the total and the longest; a slow one also gets its own line. */
  function tally(name, ms, own = true) {
    if (!on || !clean(name) || !usable(ms)) return;
    const sum = sums.get(name) || { n: 0, ms: 0, max: 0 };
    sum.n += 1;
    sum.ms += ms;
    if (ms > sum.max) sum.max = ms;
    sums.set(name, sum);
    if (own && ms >= SLOW) event(name, ms);
    else schedule();
  }

  /* Wraps a function. `name` is a string or a function of the call arguments, read after the call. */
  function timed(fn, name, report = (label, ms) => tally(label, ms)) {
    return function (...args) {
      if (!on) return fn.apply(this, args);
      const started = clock();
      const done = () => report(typeof name === "function" ? name(args) : name, clock() - started);
      let result;
      try { result = fn.apply(this, args); } catch (error) { done(); throw error; }
      if (result && typeof result.then === "function") result.then(done, done);
      else done();
      return result;
    };
  }

  /* Slow frames are counted only for a moment after input or a redraw; an idle page runs no frame loop.
     A stall that began inside that moment is counted even when its frame arrives after it. */
  let watchUntil = 0, lastFrame = 0, frameLoop = false;
  function frame(now) {
    if (!on || document.hidden) { frameLoop = false; lastFrame = 0; return; }
    if (lastFrame) {
      const gap = now - lastFrame;
      if (gap >= LONG) event("frame.long", gap);
      else if (gap >= SLOW) tally("frame.slow", gap, false);
    }
    if (now > watchUntil) { frameLoop = false; lastFrame = 0; return; }
    lastFrame = now;
    requestAnimationFrame(frame);
  }
  function watchFrames() {
    if (!on || typeof requestAnimationFrame !== "function" || document.hidden) return;
    watchUntil = clock() + WATCH;
    if (frameLoop) return;
    frameLoop = true;
    lastFrame = 0;
    requestAnimationFrame(frame);
  }

  function observe() {
    for (const type of ["pointerdown", "keydown", "wheel"]) document.addEventListener(type, watchFrames, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => { lastFrame = 0; if (document.hidden) send(); });
    window.addEventListener("pagehide", send);
    // WebKit has no Long Tasks API yet; where it exists, it is the exact figure.
    try {
      if (typeof PerformanceObserver === "function" && (PerformanceObserver.supportedEntryTypes || []).includes("longtask")) {
        new PerformanceObserver(list => { for (const entry of list.getEntries()) tally("longtask", entry.duration, entry.duration >= LONG); }).observe({ entryTypes: ["longtask"] });
      }
    } catch (error) { /* not supported */ }
  }

  function set(enabled) {
    known = true;
    on = enabled === true;
    if (!on) { clearTimeout(timer); timer = 0; events = []; sums.clear(); }
    else schedule();
  }

  return { event, tally, timed, watchFrames, observe, set, send, enabled: () => on && known };
})();

/* The React bundle reports how long an island took to mount. The id is a root id or an island kind, both constants. */
window.workSpacePerf = { mount(id, ms) { PerfLog.tally("island." + id, ms); } };

function perfJournalState(state) {
  if (!state || typeof state.enabled !== "boolean") return "Журнал недоступен в этой сборке.";
  if (!state.enabled) return "Журнал выключен. Новые записи не добавляются.";
  const size = Number(state.bytes) || 0;
  const amount = size >= 1048576 ? (size / 1048576).toFixed(1).replace(".", ",") + " МБ" : Math.ceil(size / 1024) + " КБ";
  return "Журнал включён · " + amount + (state.path ? " · " + state.path : "");
}

const perfSettingsView = VIEWS.settings;
VIEWS.settings = () => {
  perfSettingsView();
  const section = document.createElement("section");
  section.className = "card settings-card";
  section.innerHTML = '<h2>Журнал производительности</h2><p class="mu">Помогает найти, что тормозит. На этом Mac записываются только названия операций, их длительность и счётчики: запуск, переключение окон и разделов, медленные операции, синхронизация. Имён, телефонов, текстов и сумм в журнале нет, файл никуда не отправляется. Хранятся последние записи, не больше 2 МБ.</p><p class="mu" data-perf-state role="status">Проверяем…</p><label class="row"><input type="checkbox" data-perf-enabled disabled> Вести журнал</label><div class="row"><button class="g" type="button" data-perf-reveal>Показать журнал в Finder</button></div>';
  document.querySelector(".settings-grid").append(section);
  const state = section.querySelector("[data-perf-state]"), toggle = section.querySelector("[data-perf-enabled]");
  const show = result => {
    state.textContent = perfJournalState(result);
    const available = !!result && typeof result.enabled === "boolean";
    toggle.disabled = !available;
    toggle.checked = available && result.enabled;
    if (available) PerfLog.set(result.enabled);
  };
  const fail = error => { state.textContent = "Не удалось: " + error.message; };
  nativeBridge("perfJournal").then(show).catch(fail);
  toggle.onchange = () => {
    if (toggle.checked) PerfLog.set(true); else PerfLog.send();
    nativeBridge("perfJournal", { enabled: toggle.checked }).then(show).catch(fail);
  };
  section.querySelector("[data-perf-reveal]").onclick = () => { PerfLog.send(); nativeBridge("perfReveal").catch(error => alert(error.message)); };
};

const perfInit = init;
init = async () => {
  // Everything is defined by now, so the wrappers below sit outside every other layer.
  render = PerfLog.timed(render, ([animated]) => (animated ? "nav." : "refresh.") + tab, (name, ms) => {
    if (name.startsWith("nav.")) PerfLog.event(name, ms); else PerfLog.tally(name, ms);
    PerfLog.watchFrames();
  });
  saveNow = PerfLog.timed(saveNow, "page.save");
  if (typeof cloudSync === "function") cloudSync = PerfLog.timed(cloudSync, "cloud.sync");
  for (const key of Object.keys(window)) {
    if (/^workSpace[A-Za-z]+Snapshot$/.test(key) && typeof window[key] === "function") window[key] = PerfLog.timed(window[key], "snapshot." + key.slice(9, -8));
  }
  PerfLog.observe();
  nativeBridge("perfJournal").then(state => PerfLog.set(!!state && state.enabled === true)).catch(() => PerfLog.set(false));
  try {
    return await perfInit();
  } finally {
    PerfLog.event("page.ready", typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : 0);
  }
};
