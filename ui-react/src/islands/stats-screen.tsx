import { useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, chartColor, useSeriesMotion, type ChartConfig } from "../stripe/charts/chart";
import { RiseItem, RiseList, useCalmMotion } from "../stripe/motion/primitives";
import "./stats.css";

export type StatsRow = { name: string; total: number; hired: number; lost: number; refused: number; show: string; rate: number };
export type StatsSnapshot = {
  project: string;
  month: string;
  projects: string[];
  kpis: { label: string; value: string; tone: string }[];
  weeks: { label: string; count: number }[];
  outcome: { hired: number; lost: number; open: number; refused: number; attendance: string };
  funnel: { stage: string; count: number }[];
  compare: { label: string; hired: number; lost: number; refused: number; open: number }[];
  tables: { title: string; rows: StatsRow[] }[];
  apps: string;
  internship: { label: string; value: string }[];
  internshipChart: { name: string; key: string; value: number }[];
};

type Host = Window & {
  workSpaceStatsSnapshot?: () => StatsSnapshot;
  workSpaceStatsAct?: (action: string, payload?: Record<string, unknown>) => void;
};

const chartConfig = {
  hired: { label: "Вышли на смену", color: "var(--ws-chart-3)" },
  lost: { label: "Не дошли", color: "var(--ws-chart-5)" },
  refused: { label: "Отказ", color: "var(--ws-chart-4)" },
  open: { label: "В работе", color: "var(--ws-chart-1)" },
  count: { label: "Кандидаты", color: "var(--ws-chart-1)" },
  scheduled: { label: "Ожидаются", color: "var(--ws-chart-1)" },
  attended: { label: "Присутствовали", color: "var(--ws-chart-3)" },
  missed: { label: "Не явились", color: "var(--ws-chart-5)" },
  cancelled: { label: "Отменены", color: "var(--ws-chart-4)" },
} satisfies ChartConfig;

const empty: StatsSnapshot = {
  project: "", month: "", projects: [], kpis: [], weeks: [],
  outcome: { hired: 0, lost: 0, open: 0, refused: 0, attendance: "—" },
  funnel: [], compare: [], tables: [], apps: "", internship: [], internshipChart: [],
};

function read(): StatsSnapshot {
  try { return (window as Host).workSpaceStatsSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Record<string, unknown> = {}): void {
  (window as Host).workSpaceStatsAct?.(action, payload);
}

function Legend({ items }: { items: { key: string; label: string; value: number }[] }) {
  return (
    <ul className="ws-legend">
      {items.map((item) => (
        <li key={item.key}><i style={{ background: chartColor(item.key) }} /><span>{item.label}</span><b>{item.value}</b></li>
      ))}
    </ul>
  );
}

function Spark({ weeks, calm }: { weeks: StatsSnapshot["weeks"]; calm: boolean }) {
  const series = useSeriesMotion();
  if (weeks.length < 2) return null;
  return (
    <div className="ws-spark">
      <ChartContainer config={chartConfig} label="Кандидаты за 8 недель">
        <AreaChart data={weeks} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <ChartTooltip animate={!calm} />
          <Area dataKey="count" name="Кандидаты" type="monotone" stroke={chartColor("count")} fill={chartColor("count")} fillOpacity={0.16} strokeWidth={2} {...series} />
        </AreaChart>
      </ChartContainer>
    </div>
  );
}

function OutcomeChart({ outcome, calm }: { outcome: StatsSnapshot["outcome"]; calm: boolean }) {
  const series = useSeriesMotion();
  const parts = [
    { key: "hired", name: "Вышли на смену", value: outcome.hired },
    { key: "lost", name: "Не дошли", value: outcome.lost },
    { key: "open", name: "В работе", value: outcome.open },
    { key: "refused", name: "Отказ", value: outcome.refused },
  ];
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <section className="ds-panel">
      <h2>Итог выборки</h2>
      <div className="ws-donut">
        {total ? (
          <ChartContainer config={chartConfig} label="Явка и статусы">
            <PieChart>
              <ChartTooltip animate={!calm} />
              <Pie data={parts} dataKey="value" nameKey="name" innerRadius={58} outerRadius={78} paddingAngle={2} {...series}>
                {parts.map((part) => <Cell key={part.key} fill={chartColor(part.key)} />)}
              </Pie>
            </PieChart>
          </ChartContainer>
        ) : <p className="ds-muted">Нет кандидатов в этой выборке.</p>}
        <div className="ws-donut-label"><b>{outcome.attendance}</b><span>явка</span></div>
      </div>
      <Legend items={parts.map((part) => ({ key: part.key, label: part.name, value: part.value }))} />
    </section>
  );
}

function Funnel({ rows, calm }: { rows: StatsSnapshot["funnel"]; calm: boolean }) {
  const series = useSeriesMotion();
  return (
    <section className="ds-panel ws-funnel">
      <h2>Воронка обработки</h2>
      {rows.length ? (
        <ChartContainer config={chartConfig} label="Воронка обработки">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--ws-chart-grid)" />
            <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="stage" width={132} tick={{ fill: "var(--ws-text-secondary)", fontSize: 12 }} tickLine={false} axisLine={false} />
            <ChartTooltip animate={!calm} />
            <Bar dataKey="count" name="Кандидаты" fill={chartColor("count")} radius={4} {...series} />
          </BarChart>
        </ChartContainer>
      ) : <p className="ds-muted">Нет этапов.</p>}
    </section>
  );
}

function Compare({ rows, calm }: { rows: StatsSnapshot["compare"]; calm: boolean }) {
  const series = useSeriesMotion();
  if (!rows.length) return null;
  return (
    <section className="ds-panel">
      <h2>Сравнение складов</h2>
      <ChartContainer config={chartConfig} label="Сравнение складов">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--ws-chart-grid)" />
          <XAxis dataKey="label" tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} width={36} tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
          <ChartTooltip animate={!calm} />
          <Bar dataKey="hired" name="Вышли на смену" stackId="status" fill={chartColor("hired")} {...series} />
          <Bar dataKey="lost" name="Не дошли" stackId="status" fill={chartColor("lost")} {...series} />
          <Bar dataKey="refused" name="Отказ" stackId="status" fill={chartColor("refused")} {...series} />
          <Bar dataKey="open" name="В работе" stackId="status" fill={chartColor("open")} radius={[4, 4, 0, 0]} {...series} />
        </BarChart>
      </ChartContainer>
      <Legend items={[
        { key: "hired", label: "Вышли на смену", value: rows.reduce((sum, row) => sum + row.hired, 0) },
        { key: "lost", label: "Не дошли", value: rows.reduce((sum, row) => sum + row.lost, 0) },
        { key: "refused", label: "Отказ", value: rows.reduce((sum, row) => sum + row.refused, 0) },
        { key: "open", label: "В работе", value: rows.reduce((sum, row) => sum + row.open, 0) },
      ]} />
    </section>
  );
}

function Tables({ tables }: { tables: StatsSnapshot["tables"] }) {
  return (
    <>
      {tables.map((table) => (
        <section className="ds-panel" key={table.title}>
          <h2>{table.title}</h2>
          <div className="ds-table-wrap">
            <table>
              <thead>
                <tr><th></th><th>Всего</th><th>Вышли</th><th>Не дошли</th><th>Отказ</th><th>Явка</th><th></th></tr>
              </thead>
              <tbody>
                {table.rows.length ? table.rows.map((row) => (
                  <tr key={row.name}>
                    <td>{row.name}</td>
                    <td className="num">{row.total}</td>
                    <td className="num pos">{row.hired}</td>
                    <td className="num neg">{row.lost}</td>
                    <td className="num">{row.refused}</td>
                    <td className="num">{row.show}</td>
                    <td><span className="ws-bar"><i style={{ width: `${Math.round(row.rate * 100)}%` }} /></span></td>
                  </tr>
                )) : <tr><td colSpan={7} className="ds-muted">Нет данных</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  );
}

export function StatsScreen() {
  const calm = useCalmMotion();
  const series = useSeriesMotion();
  const [data, setData] = useState<StatsSnapshot>(read);
  useEffect(() => {
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);
  return (
    <div className="ws-stats">
      <section className="ds-panel">
        <div className="ds-tools">
          <label>Проект
            <select id="xp" value={data.project} onChange={(event) => act("project", { project: event.target.value })}>
              <option value="">Все</option>
              {data.projects.map((project) => <option key={project} value={project}>{project}</option>)}
            </select>
          </label>
          <label>Месяц
            <input id="xm" type="month" value={data.month} onChange={(event) => act("month", { month: event.target.value })} />
          </label>
        </div>
      </section>
      <RiseList className="ds-kpis">
        {data.kpis.map((kpi, index) => (
          <RiseItem className="ds-kpi" key={kpi.label}>
            <span>{kpi.label}</span>
            <b className={kpi.tone}>{kpi.value}</b>
            {index === 0 ? <Spark weeks={data.weeks} calm={calm} /> : null}
          </RiseItem>
        ))}
      </RiseList>
      <div className="ws-stats-charts">
        <OutcomeChart outcome={data.outcome} calm={calm} />
        <Funnel rows={data.funnel} calm={calm} />
      </div>
      <Compare rows={data.compare} calm={calm} />
      <Tables tables={data.tables} />
      {data.apps ? <p className="ds-note">{data.apps}</p> : null}
      <section className="ds-panel">
        <h2>Стажировки · по дате назначения</h2>
        <p className="ds-muted">Период и проект задаются фильтрами выше. События учитываются отдельно от количества кандидатов; наступление даты не подтверждает явку.</p>
        <div className="ds-kpis">
          {data.internship.map((item) => (
            <div className="ds-kpi" key={item.label}><span>{item.label}</span><b>{item.value}</b></div>
          ))}
        </div>
        {data.internshipChart.length ? (
          <ChartContainer config={chartConfig} label="Стажировки по результату">
            <BarChart data={data.internshipChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--ws-chart-grid)" />
              <XAxis dataKey="name" tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} width={32} tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
              <ChartTooltip animate={!calm} />
              <Bar dataKey="value" name="События" radius={4} {...series}>
                {data.internshipChart.map((item) => <Cell key={item.key} fill={chartColor(item.key)} />)}
              </Bar>
            </BarChart>
          </ChartContainer>
        ) : null}
      </section>
    </div>
  );
}
