// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { DesignSettings, Island } from "./gate";
import { DESIGN_STORAGE_KEY } from "./theme/types";

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
  delete document.documentElement.dataset.design;
});

describe("design system switch", () => {
  it("keeps the classic screen until the new interface is chosen", async () => {
    const screen = document.createElement("div");
    const settings = document.createElement("div");
    document.body.append(screen, settings);
    await act(async () => {
      createRoot(screen).render(<Island classic={<p>classic-screen</p>} stripe={<p>stripe-screen</p>} />);
      createRoot(settings).render(<DesignSettings />);
    });
    expect(settings.textContent).toContain("Классический интерфейс");
    expect(settings.textContent).toContain("Новый интерфейс");
    expect(screen.textContent).toContain("classic-screen");
    expect(screen.textContent).not.toContain("stripe-screen");
    const stripe = [...settings.querySelectorAll("input")].find((input) => (input as HTMLInputElement).value === "stripe") as HTMLInputElement;
    await act(async () => { stripe.click(); });
    expect(localStorage.getItem(DESIGN_STORAGE_KEY)).toBe("stripe");
    expect(screen.textContent).toContain("stripe-screen");
    expect(screen.textContent).not.toContain("classic-screen");
    const classic = [...settings.querySelectorAll("input")].find((input) => (input as HTMLInputElement).value === "classic") as HTMLInputElement;
    await act(async () => { classic.click(); });
    expect(localStorage.getItem(DESIGN_STORAGE_KEY)).toBe("classic");
    expect(screen.textContent).toContain("classic-screen");
    expect(screen.textContent).not.toContain("stripe-screen");
  });
});
