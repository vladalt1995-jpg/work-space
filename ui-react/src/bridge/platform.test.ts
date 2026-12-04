import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { platformActions } from "./actions";
import { platform } from "./platform";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function swiftPlatformActions(source: string): string[] {
  const start = source.indexOf("func userContentController(");
  const end = source.indexOf("func importData(", start);
  if (start < 0 || end < 0) throw new Error("platform handler was not found in main.swift");
  const actions = new Set<string>();
  for (const line of source.slice(start, end).split(/\r?\n/)) {
    const match = /^case\s+((?:"[^"]+"\s*,\s*)*"[^"]+")\s*:/.exec(line.trim());
    if (!match) continue;
    for (const name of match[1].matchAll(/"([^"]+)"/g)) actions.add(name[1]);
  }
  return [...actions].sort();
}

describe("platform bridge contract", () => {
  it("matches the Swift platform handler exactly", () => {
    const swift = swiftPlatformActions(readFileSync(join(appRoot, "Sources/main.swift"), "utf8"));
    expect([...platformActions].sort()).toEqual(swift);
    expect(new Set(platformActions).size).toBe(platformActions.length);
  });

  it("posts the typed action and does not let extra fields replace it", async () => {
    const calls: unknown[] = [];
    Object.assign(globalThis, {
      window: {
        webkit: {
          messageHandlers: {
            platform: {
              postMessage: (body: { action: string }) => {
                calls.push(body);
                return Promise.resolve({ ok: true });
              },
            },
          },
        },
      },
    });
    await expect(platform("snapshot", { action: "save", text: "no" })).resolves.toEqual({ ok: true });
    expect(calls).toEqual([{ action: "snapshot", text: "no" }]);
  });

  it("rejects when the native bridge is absent", async () => {
    delete (globalThis as { window?: Window }).window;
    await expect(platform("load")).rejects.toThrow("Мост platform недоступен");
  });

  afterEach(() => {
    Object.assign(globalThis, { window: undefined });
  });
});
