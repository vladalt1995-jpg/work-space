// @vitest-environment jsdom
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { RiseItem, RiseList, Swap, riseStagger } from "./primitives";

function mount(element: React.ReactNode): { host: HTMLElement; close: () => void } {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => root.render(element));
  return { host, close: () => { root.unmount(); host.remove(); } };
}

const opacity = (host: HTMLElement, selector: string) => (host.querySelector(selector) as HTMLElement).style.opacity;

afterEach(() => {
  delete document.documentElement.dataset.motion;
});

describe("list cascade", () => {
  it("keeps the 30 ms step for short lists and never stretches a long one past 120 ms", () => {
    expect(riseStagger(1, true)).toBe(0);
    expect(riseStagger(3, true)).toBeCloseTo(0.03);
    expect(riseStagger(5, true)).toBeCloseTo(0.03);
    for (const count of [6, 12, 50, 500]) {
      const step = riseStagger(count, true);
      expect(step).toBeLessThan(0.03);
      expect(step * (count - 1)).toBeCloseTo(0.12);
    }
  });

  it("has no cascade when motion is off", () => {
    expect(riseStagger(50, false)).toBe(0);
  });
});

describe("entry motion", () => {
  const view = (
    <Swap viewKey="list">
      <RiseList><RiseItem className="row">строка</RiseItem></RiseList>
    </Swap>
  );

  it("starts a new view hidden and lets it rise", () => {
    const { host, close } = mount(view);
    expect(opacity(host, "div")).toBe("0");
    expect(opacity(host, ".row")).toBe("0");
    close();
  });

  it("draws at once when the app setting is «Без анимации»", () => {
    document.documentElement.dataset.motion = "none";
    const { host, close } = mount(view);
    expect(opacity(host, "div")).not.toBe("0");
    expect(opacity(host, ".row")).not.toBe("0");
    close();
  });
});
