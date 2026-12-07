import { createContext, useContext, useId, type ReactElement, type ReactNode } from "react";
import { ResponsiveContainer, Tooltip, type TooltipContentProps } from "recharts";
import { useEntryMotion } from "../motion/primitives";
import "./chart.css";

export type ChartConfig = Record<string, { label?: ReactNode; color?: string }>;

const ChartContext = createContext<ChartConfig | null>(null);

function useChart(): ChartConfig {
  const config = useContext(ChartContext);
  if (!config) throw new Error("График должен быть внутри ChartContainer");
  return config;
}

function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const rules = Object.entries(config)
    .filter(([, item]) => item.color)
    .map(([key, item]) => `[data-chart="${id}"] { --color-${key}: ${item.color}; }`)
    .join("\n");
  if (!rules) return null;
  return <style>{rules}</style>;
}

export function ChartContainer({
  config,
  children,
  label,
}: {
  config: ChartConfig;
  children: ReactElement;
  label: string;
}) {
  const chartId = `ws-${useId().replace(/:/g, "")}`;
  return (
    <ChartContext.Provider value={config}>
      <div className="ws-chart" data-chart={chartId} role="img" aria-label={label}>
        <ChartStyle id={chartId} config={config} />
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

export function ChartTooltip({ animate = true }: { animate?: boolean }) {
  return <Tooltip isAnimationActive={animate} cursor={{ stroke: "var(--ws-border)", fill: "var(--ws-bg-subtle)" }} content={<ChartTooltipContent />} />;
}

function ChartTooltipContent({ active, payload, label }: Partial<TooltipContentProps>) {
  const config = useChart();
  if (!active || !payload?.length) return null;
  return (
    <div className="ws-chart-tip">
      {label !== undefined && label !== "" ? <p className="ws-chart-tip-label">{label}</p> : null}
      {payload.map((item) => {
        const key = String(item.dataKey ?? "");
        const name = config[key]?.label || item.name || key;
        return (
          <p key={key || String(name)}>
            <span>{name}</span>
            <b>{String(item.value ?? "")}</b>
          </p>
        );
      })}
    </div>
  );
}

export type SeriesMotion = {
  isAnimationActive: boolean;
  animationBegin: number;
  animationDuration: number;
  animationEasing: "ease-out";
};

/**
 * Series props. Recharts draws an area or a pie for 1.5 s by default; the design system
 * caps a large transition at 280 ms. The entry is skipped for reduced motion and for a
 * redraw of the same view.
 */
export function useSeriesMotion(): SeriesMotion {
  return { isAnimationActive: useEntryMotion(), animationBegin: 0, animationDuration: 280, animationEasing: "ease-out" };
}

export function chartColor(key: string): string {
  return `var(--color-${key}, var(--ws-chart-1))`;
}
