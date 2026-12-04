import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("island css", () => {
  it("only styles the react host and does not add keyframes", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "styles.css"), "utf8");
    expect(css).toContain("#workspace-react-island");
    expect(css).not.toContain("@keyframes");
    expect(css).not.toContain("</style");
    for (const rule of css.matchAll(/([^{}]+)\{/g)) {
      const selector = rule[1].trim();
      if (!selector) continue;
      for (const part of selector.split(",")) expect(part).toContain("#workspace-react-island");
    }
  });
});
