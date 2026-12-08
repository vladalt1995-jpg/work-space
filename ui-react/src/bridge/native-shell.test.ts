import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const swift = (name: string) => readFileSync(join(appRoot, "Sources", name), "utf8");

/** Text checks only: Swift is built and run on the Mac, not here. */
describe("native shell: tab shortcuts", () => {
  const shell = swift("main.swift");
  const rules = swift("PortalIdentity.swift");
  const chrome = swift("Chrome.swift");

  it("gives ⌘1–⌘4 to Work Space, Telegram, MAX and WhatsApp in bar order", () => {
    expect(rules).toContain('static let titles = ["Work Space", "Telegram", "MAX", "WhatsApp"]');
    expect(rules).toContain("String(tab + 1)");
    expect(shell).toContain('NSMenu(title: "Вид")');
    expect(shell).toContain("for (index, title) in TabShortcut.titles.enumerated()");
    expect(shell).toContain("#selector(selectTabFromMenu(_:)), keyEquivalent: TabShortcut.keyEquivalent(tab: index)");
    expect(shell).toContain("ChromeTabs(labels:TabShortcut.titles)");
  });

  it("switches the same way a click does and then focuses the shown page", () => {
    const start = shell.indexOf("func selectTab(_ index: Int)");
    const body = shell.slice(start, shell.indexOf("\n    }\n", start));
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain("tabs.selectedSegment = index");
    expect(body.indexOf("switchTab()")).toBeGreaterThan(body.indexOf("tabs.selectedSegment = index"));
    expect(body.indexOf("window.makeFirstResponder(shown)")).toBeGreaterThan(body.indexOf("switchTab()"));
    expect(body).toContain("window.attachedSheet == nil");
  });

  it("keeps Select All on ⌘A and the protected copy on ⌘S, and takes no digit elsewhere", () => {
    expect(shell).toContain('"Выбрать всё", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"');
    expect(shell).toContain('"Сохранить защищённую копию…", action: #selector(exportVault), keyEquivalent: "s"');
    expect(shell).not.toMatch(/keyEquivalent:\s*"[0-9]"/);
  });

  it("shows the shortcut in the tab tooltips", () => {
    expect(chrome.match(/TabShortcut\.hint\(tab:index\)/g)?.length).toBe(2);
  });
});

describe("native shell: interface choice", () => {
  const shell = swift("main.swift");
  const rules = swift("PortalIdentity.swift");

  it("keeps the choice in UserDefaults on this Mac and accepts known values only", () => {
    expect(rules).toContain('static let defaultsKey = "workspaceDesign"');
    expect(rules).toContain('static let designs = ["classic", "stripe"]');
    expect(rules).toContain('static let schemes = ["light", "dark"]');
    expect(shell).toContain('case "designSettings", "designSave":');
    expect(shell).toContain("ShellChoice.merged(stored:UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey),request:body)");
    expect(shell).toContain("UserDefaults.standard.set(choice,forKey:ShellChoice.defaultsKey)");
  });

  it("hands the choice to the page before its scripts and leaves the workspace store non-persistent", () => {
    const start = shell.indexOf("let config = WKWebViewConfiguration()");
    const setup = shell.slice(start, shell.indexOf("workspace.loadFileURL", start));
    expect(setup).toContain("config.websiteDataStore = .nonPersistent()");
    expect(setup).toContain("ShellChoice.startScript(UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey))");
    expect(setup).toContain("WKUserScript(source:script,injectionTime:.atDocumentStart,forMainFrameOnly:true)");
    expect(rules).toContain("if(!localStorage.getItem('");
  });

  it("loads the shell glue before the screen bridges", () => {
    const prepare = readFileSync(join(appRoot, "scripts/prepare_resources.py"), "utf8");
    const glue = prepare.indexOf("Resources/stripe-shell.js");
    expect(glue).toBeGreaterThan(-1);
    expect(glue).toBeLessThan(prepare.indexOf("Resources/candidates-bridge.js"));
    expect(glue).toBeGreaterThan(prepare.indexOf("Resources/native.js"));
  });
});

describe("native shell: top bar palettes", () => {
  const shell = swift("main.swift");
  const rules = swift("PortalIdentity.swift");
  const chrome = swift("Chrome.swift");
  const legacy = readFileSync(join(appRoot, "Resources/native.js"), "utf8");

  it("knows the two stripe palettes in Swift and sends the same names from the page", () => {
    expect(rules).toContain('static let chromePalettes = ["light", "graphite", "indigo", "emerald", "amber", "stripe-light", "stripe-dark"]');
    expect(chrome).toContain('if name == "stripe-light" {');
    expect(chrome).toContain('if name == "stripe-dark" {');
    expect(shell).toContain('body["palette"] as? String,ShellChoice.chromePalettes.contains(name)');
    const glue = readFileSync(join(appRoot, "Resources/stripe-shell.js"), "utf8");
    expect(glue).toContain('"stripe-dark" : "stripe-light"');
  });

  it("leaves the classic palettes as they were", () => {
    expect(chrome).toContain('if name == "light" { return Self(background:color(0xf3f0e9),surface:color(0xfaf7f0),border:color(0xd8d4cd),text:color(0x252c36),muted:color(0x64717e),accent:color(0x527eaf),selection:color(0xe5e7e6),dark:false) }');
    expect(chrome).toContain("return Self(background:color(0x302e2c),surface:color(0x3a3836),border:color(0x4b4844),text:color(0xfffaf3),muted:color(0xc3bcb4),accent:color(colors.0),selection:color(colors.1),dark:true)");
    for (const line of ['case "amber": colors=(0xe6c38b,0x514735)', 'case "emerald": colors=(0x92d8b1,0x35483c)', 'case "indigo": colors=(0xb3a7eb,0x443e52)', "default: colors=(0x8cbdfd,0x3c4652)"]) expect(chrome).toContain(line);
  });

  it("starts the bar in the saved interface and asks one place for the palette", () => {
    expect(shell).toContain('applyChrome(ShellChoice.chromePalette(UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey)) ?? "light")');
    expect(legacy.match(/nativeBridge\('appearance',\{palette:chromePalette\(\)\}\)/g)?.length).toBe(2);
    expect(legacy).not.toContain("{palette:curPal()}");
    expect(legacy).not.toContain("{palette:key}");
  });
});

describe("native shell: performance journal", () => {
  const shell = swift("main.swift");
  const journal = swift("PerfJournal.swift");
  const script = (name: string) => readFileSync(join(appRoot, "scripts", name), "utf8");

  it("keeps the journal in the application folder, bounded, and sends it nowhere", () => {
    expect(journal).toContain('root.appendingPathComponent("Logs", isDirectory: true)');
    expect(journal).toContain('static let fileName = "performance.log"');
    expect(journal).toContain("static let fileLimit = 1_000_000");
    expect(journal).toContain("attributes: [.posixPermissions: 0o600]");
    expect(journal).not.toMatch(/URLSession|URLRequest|http/i);
    expect(shell).toContain("PerfJournal.shared.start(directory: vault.directory, enabled: PerfJournal.storedEnabled(),");
  });

  it("takes names and numbers only from the page", () => {
    expect(shell).toContain('replyHandler(["accepted":PerfJournal.shared.ingest(body["events"])],nil)');
    expect(journal).toContain("guard let fields = row as? [String: Any], let name = PerfJournal.cleanName(fields[\"name\"]) else { continue }");
    expect(journal).toContain('for key in ["ms", "n", "max"] { if let number = PerfJournal.cleanNumber(fields[key]) { values[key] = number } }');
    expect(journal).toContain("for byte in name.utf8 where !(isLetter(byte) || byte == 46 || byte == 45) { return nil }");
  });

  it("times every bridge answer in one place and still answers exactly as before", () => {
    const start = shell.indexOf("func userContentController(_ controller: WKUserContentController");
    const head = shell.slice(start, shell.indexOf("switch action {", start));
    expect(head).toContain("replyHandler original: @escaping (Any?, String?) -> Void");
    expect(head).toContain('else { original(nil, "Доступ запрещён"); return }');
    expect(head).toContain("if let name = PerfJournal.bridgeName(action) { PerfJournal.shared.record(name, since: received, slowOnly: true) }");
    expect(head.match(/original\(value, error\)/g)?.length).toBe(1);
    expect(journal).toContain('static let waitsForUser: Set<String> = ["updateFile", "filePick", "fileDownload", "documentsChooseRoot", "documentsImport", "download", "cloudLogin", "updateInstall"]');
  });

  it("records the launch, window switches and messenger loads by fixed names", () => {
    for (const line of [
      'PerfJournal.shared.record("app.window", since: launchStarted)',
      'PerfJournal.shared.record("app.page-loaded",since:started)',
      'PerfJournal.shared.record("app.base-ready",since:started)',
      'PerfJournal.shared.record("app.ui-ready",since:started)',
      'defer { PerfJournal.shared.record("tab." + PerfJournal.tabName(tabs.selectedSegment), since: started) }',
      'PerfJournal.shared.record("portal."+PerfJournal.tabName(loaded)+".loaded",since:started)',
    ]) expect(shell).toContain(line);
    expect(journal).toContain('static let tabNames = ["workspace", "telegram", "max", "whatsapp"]');
  });

  it("can be switched off, opened from the menu, and is built and tested on the Mac", () => {
    expect(shell).toContain('if let enabled=body["enabled"] as? Bool {UserDefaults.standard.set(enabled,forKey:PerfJournal.defaultsKey);PerfJournal.shared.setEnabled(enabled)}');
    expect(shell).toContain('dataMenu.addItem(withTitle: "Показать журнал производительности", action: #selector(showPerformanceJournal), keyEquivalent: "")');
    expect(shell).toContain("NSWorkspace.shared.activateFileViewerSelecting([file])");
    expect(script("build.sh")).toContain('"$APP_ROOT/Sources/PerfJournal.swift"');
    expect(script("test.sh")).toContain('"$APP_ROOT/Sources/PerfJournal.swift" "$APP_ROOT/Tests/PerfJournalTests.swift" -o "$APP_ROOT/build/perf-journal-tests"');
    expect(script("test.sh")).toContain('\n"$APP_ROOT/build/perf-journal-tests"\n');
  });

  it("loads the page side before the settings filters are built", () => {
    const prepare = script("prepare_resources.py");
    const page = prepare.indexOf("Resources/perf-journal.js");
    expect(page).toBeGreaterThan(prepare.indexOf("Resources/motion.js"));
    expect(page).toBeLessThan(prepare.indexOf("Resources/glass-ui.js"));
  });
});
