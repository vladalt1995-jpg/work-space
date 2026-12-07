// @vitest-environment jsdom
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { MotionScopeProvider } from "../motion/primitives";
import { useSeriesMotion, type SeriesMotion } from "./chart";

function read(settled = false): SeriesMotion {
  let seen: SeriesMotion | null = null;
  function Probe() {
    seen = useSeriesMotion();
    return null;
  }
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<MotionScopeProvider value={{ host: "ws-test-chart", settled }}><Probe /></MotionScopeProvider>));
  root.unmount();
  return seen as unknown as SeriesMotion;
}

afterEach(() => {
  delete document.documentElement.dataset.motion;
});

describe("chart series motion", () => {
  it("draws within the 280 ms limit of the design system, with no start delay", () => {
    const motion = read();
    expect(motion.isAnimationActive).toBe(true);
    expect(motion.animationBegin).toBe(0);
    expect(motion.animationDuration).toBeLessThanOrEqual(280);
  });

  it("does not animate a redraw or a screen with motion switched off", () => {
    expect(read(true).isAnimationActive).toBe(false);
    document.documentElement.dataset.motion = "none";
    expect(read().isAnimationActive).toBe(false);
  });
});
