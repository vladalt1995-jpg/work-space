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
