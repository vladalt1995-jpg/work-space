// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { SettingsScreen } from "./settings-screen";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

function page(): HTMLDivElement {
  const root = document.createElement("div");
  root.id = "ws-settings-root";
  const frame = document.createElement("div");
  frame.id = "ws-settings-frame";
  const card = document.createElement("section");
  card.className = "settings-card";
  card.innerHTML = "<h2>Безопасность</h2><button type=\"button\" data-settings-category=\"security\">Безопасность и копии</button>";
  root.append(frame, card);
  document.body.append(root);
  return root;
}

describe("stripe settings shell", () => {
  it("keeps the existing sections beside the island", async () => {
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = page();
    const frame = root.querySelector("#ws-settings-frame") as HTMLDivElement;
    await act(async () => { createRoot(frame).render(<Island classic={null} stripe={<SettingsScreen />} />); });
    expect(root.dataset.stripeSettings).toBe("1");
    expect(root.textContent).toContain("Безопасность");
    expect(root.querySelector("[data-settings-category='security']")).not.toBeNull();
    expect(frame.querySelector("h2")).toBeNull();
    root.remove();
  });

  it("does not mark the page while classic is selected", async () => {
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const root = page();
    const frame = root.querySelector("#ws-settings-frame") as HTMLDivElement;
    await act(async () => { createRoot(frame).render(<Island classic={null} stripe={<SettingsScreen />} />); });
    expect(root.dataset.stripeSettings).toBeUndefined();
    expect(root.textContent).toContain("Безопасность и копии");
    root.remove();
  });
});
