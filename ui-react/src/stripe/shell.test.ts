import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const glass = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../Resources/glass.css"), "utf8");

describe("stripe shell", () => {
  it("keeps classic frost and flattens only the stripe window and sidebar", () => {
    expect(glass).toContain(".side{position:sticky;top:20px");
    expect(glass).toContain("backdrop-filter:blur(22px) saturate(1.1)");
    expect(glass).toContain("body::after{filter:blur(5px)");
    expect(glass).toContain('html[data-design="stripe"] body{background:#0a1628}');
    expect(glass).toContain('html[data-design="stripe"] body::before,html[data-design="stripe"] body::after{display:none');
    expect(glass).toContain('html[data-design="stripe"] .side{background:#122033');
    expect(glass).toContain('html[data-design="stripe"][data-scheme="light"] body{background:#f6f9fc}');
    const stripeSide = glass.slice(glass.indexOf('html[data-design="stripe"] .side{'));
    expect(stripeSide.startsWith('html[data-design="stripe"] .side{background:#122033;border:1px solid #24344a;border-radius:8px;box-shadow:none;backdrop-filter:none')).toBe(true);
    expect(glass).toContain('html[data-design="classic"] body::before,html[data-design="classic"] body::after{display:block}');
    expect(glass).toContain('html[data-design="stripe"] .phead h2{color:#f6f9fc}');
    expect(glass).toContain('html[data-design="stripe"][data-scheme="light"] .phead h2{color:#0a2540}');
    expect(glass).toContain('html[data-design="stripe"][data-scheme="light"] .phead p{color:#425466}');
    expect(glass).toContain('html[data-design="stripe"] #ksb{background:#1c2e48');
    expect(glass).toContain('html[data-design="stripe"] .phead .wk{background:#122033');
    expect(glass).toContain('html[data-design="stripe"] dialog#kdlg{background:#122033');
    expect(glass).toContain('html[data-design="stripe"] dialog#kdlg::backdrop{background:rgba(0,0,0,.55);backdrop-filter:none');
    expect(glass).toContain('html[data-design="stripe"][data-scheme="light"] #ksb{background:#ffffff');
    expect(glass).toContain('html[data-design="stripe"][data-scheme="light"] dialog#kdlg{background:#ffffff');
  });

  it("leaves no blur on any dialog or backdrop in stripe and keeps the classic frost", () => {
    expect(glass).toContain("dialog.cdlg,dialog.kdlg,dialog#phdlg,dialog.cloud-conflicts{background:#34312ff7;backdrop-filter:blur(22px)");
    expect(glass).toContain("dialog::backdrop{background:#11131873;backdrop-filter:blur(6px)}");
    expect(glass).toContain('html[data-design="stripe"] dialog,html[data-design="stripe"] dialog::backdrop{backdrop-filter:none;-webkit-backdrop-filter:none}');
  });
});