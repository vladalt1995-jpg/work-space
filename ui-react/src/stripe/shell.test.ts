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
  });
});