// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../Resources/react/workspace-react.js"), "utf8");

describe("production react bundle", () => {
  it("is the main screen and does not open a network client", () => {
    expect(source.startsWith("/*work-space-react*/")).toBe(true);
    expect(source).not.toContain('localStorage.getItem("hr_react")');
    expect(source).not.toMatch(/<\/script/i);
    expect(source).not.toContain("127.0.0.1");
    expect(source).not.toContain("localhost");
    expect(source).not.toContain("sourceMappingURL");
    expect(source).not.toContain("import.meta");
  });

  it("draws updates without a preference flag", async () => {
    document.body.innerHTML = "<div class='settings-grid'></div>";
    window.alert = () => undefined;
    window.webkit = {
      messageHandlers: {
        platform: {
          postMessage: () => Promise.resolve({ current: "1.8.0", busy: false, message: "Проверьте наличие новой версии.", percent: 0, ready: false }),
        },
      },
    };
    window.eval(source);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(document.querySelector("[data-update='check']")).not.toBeNull();
    expect(document.body.textContent).toContain("Дизайн-система");
  });
});
