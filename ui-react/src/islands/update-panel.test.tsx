// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INSTALL_CONFIRM, UpdatePanel } from "./update-panel";

const ready = { current: "1.4.9", busy: false, message: "Доступна версия 9.9.9", percent: 0, ready: true, available: "9.9.9", notes: "заметка" };

function installBridge(answer: boolean) {
  const calls: string[] = [];
  let confirmed = "";
  window.confirm = (text?: string) => {
    confirmed = String(text);
    return answer;
  };
  window.alert = () => undefined;
  window.webkit = {
    messageHandlers: {
      platform: {
        postMessage: (body) => {
          calls.push(String(body.action));
          if (body.action === "updateInstall") return Promise.resolve({ ...ready, message: "ставим", ready: true, available: "9.9.9" });
          return Promise.resolve(ready);
        },
      },
    },
  };
  return { calls, confirmed: () => confirmed };
}

describe("update island", () => {
  it("uses the same actions and asks before install", async () => {
    const bridge = installBridge(false);
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createRoot(host).render(<UpdatePanel />);
    });
    expect(host.textContent).toContain("Установлена версия 1.4.9");
    expect(host.textContent).toContain("Проверить обновления");
    const click = (label: string) => {
      const button = [...host.querySelectorAll("button")].find((item) => item.textContent === label);
      if (!button) throw new Error(label);
      return button;
    };
    await act(async () => {
      click("Проверить обновления").click();
    });
    expect(bridge.calls).toContain("updateCheck");
    await act(async () => {
      click("Установить и перезапустить").click();
    });
    expect(bridge.confirmed()).toBe(INSTALL_CONFIRM);
    expect(bridge.calls).not.toContain("updateInstall");
    expect(host.querySelector("input")).toBeNull();
  });

  it("keeps the legacy section behind the flag and still prepares install", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../Resources/update-ui.js"), "utf8");
    expect(source).toContain("function reactUpdates(){return true;}");
    expect(source).toContain("window.nativePrepareUpdate");
  });
});
