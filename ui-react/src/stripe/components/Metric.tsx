import type { ReactNode } from "react";

export type MetricProps = {
  label: string;
  value: string;
  hint?: ReactNode;
};

export function Metric({ label, value, hint }: MetricProps) {
  return (
    <article className="ws-card ws-card-pad">
      <p className="ws-metric-label">{label}</p>
      <p className="ws-metric-value">{value}</p>
      {hint ? <p className="ws-metric-hint">{hint}</p> : null}
    </article>
  );
}
