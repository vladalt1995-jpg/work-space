import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));

function read(path: string): string {
  return readFileSync(path, "utf8");
}

describe("stripe tokens", () => {
  it("keeps dashboard surfaces on --ws-* and drops warm glass", () => {
    const tokens = read(join(root, "tokens.css"));
    const today = read(join(root, "../islands/today.css"));
    const candidates = read(join(root, "../islands/candidates.css"));
    for (const css of [tokens, today, candidates]) {
      expect(css).not.toMatch(/blur\s*\(/);
      expect(css).not.toContain("--ws-blur");
      expect(css).not.toContain("--ws-surface");
      expect(css).not.toContain("backdrop-filter");
    }
    expect(tokens).toContain("--ws-chart-1: #635bff");
    expect(tokens).toContain("--ws-accent: #635bff");
    expect(tokens).toContain("--ws-chart-grid: #24344a");
    expect(tokens).toContain("prefers-reduced-motion");
  });
});