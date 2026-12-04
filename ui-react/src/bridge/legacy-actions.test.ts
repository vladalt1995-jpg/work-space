import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { platformActions } from "./actions";

const resources = join(dirname(fileURLToPath(import.meta.url)), "../../../Resources");
const known = new Set<string>(platformActions);

function javascriptFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "react" || entry.name === "workspace.html") return [];
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return javascriptFiles(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });
}

describe("legacy platform clients", () => {
  it("only call actions the Swift handler implements", () => {
    const used = new Set<string>();
    for (const file of javascriptFiles(resources)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/\b(?:nativeBridge|fileAction)\(\s*(['"])([^'"$]+)\1(?!\s*\+)/g)) used.add(match[2]);
      for (const match of source.matchAll(/data-settings-native="([^"]+)"/g)) used.add(match[1]);
    }
    const unknown = [...used].filter((action) => !known.has(action)).sort();
    expect(unknown).toEqual([]);
    expect(used.size).toBeGreaterThan(20);
  });

  it("keeps the composed update-ui actions inside the contract", () => {
    const source = readFileSync(join(resources, "update-ui.js"), "utf8");
    const buttons = [...source.matchAll(/data-update="([^"]+)"/g)].map((match) => match[1]);
    expect(buttons.length).toBeGreaterThan(0);
    const composed = buttons.map((name) => "update" + name[0].toUpperCase() + name.slice(1));
    expect(composed.filter((action) => !known.has(action))).toEqual([]);
  });
});
