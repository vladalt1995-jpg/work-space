import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, chartColor, useSeriesMotion, type ChartConfig } from "../stripe/charts/chart";
import { RiseItem, RiseList, useCalmMotion } from "../stripe/motion/primitives";
import "./leads.css";

export type LeadProject = { id: string; name: string; headcount: number; open: boolean };
export type LeadsSnapshot = { projects: LeadProject[]; openCount: number; closedCount: number; headcount: number };

type Host = Window & {
  workSpaceLeadsSnapshot?: () => LeadsSnapshot;
  workSpaceLeadsAct?: (action: string, payload?: Record<string, unknown>) => void;
};

const chartConfig = { headcount: { label: "Людей", color: "var(--ws-chart-1)" } } satisfies ChartConfig;
const empty: LeadsSnapshot = { projects: [], openCount: 0, closedCount: 0, headcount: 0 };

function read(): LeadsSnapshot {
  try { return (window as Host).workSpaceLeadsSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Record<string, unknown> = {}): void {
  (window as Host).workSpaceLeadsAct?.(action, payload);
}

/**
 * The screen stays mounted across refresh(), so a count changed elsewhere (cloud sync, import)
 * has to reach the field. A field the person is typing in is left alone.
 */
function CountField({ project }: { project: LeadProject }) {
  const field = useRef<HTMLInputElement>(null);
  const dirty = useRef(false);
  useLayoutEffect(() => {
    const input = field.current;
    const current = String(project.headcount);
    if (input && document.activeElement !== input && input.value !== current) input.value = current;
  }, [project.headcount]);
  return <input ref={field} type="number" min={0} data-lead-count={project.id} defaultValue={project.headcount}
    onFocus={() => { dirty.current = false; }}
    onBlur={(event) => {
      if (!dirty.current) {
        const current = String(project.headcount);
        if (event.target.value !== current) event.target.value = current;
      }
      dirty.current = false;
    }}
    onChange={(event) => { dirty.current = true; act("count", { id: project.id, headcount: event.target.value }); }} />;
}

export function LeadsScreen() {
  const calm = useCalmMotion();
  const series = useSeriesMotion();
  const [data, setData] = useState<LeadsSnapshot>(read);
  useEffect(() => {
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);
  return (
    <div className="ws-leads">
      <section className="ds-panel">
        <h2>Лидогенерация</h2>
        <p className="ds-muted">Открытые проекты и количество людей. Суммы ФОТ здесь не показываются и не меняются.</p>
        <div className="ds-tools">
          <label>Проект<input id="lead-name" placeholder="Склад" /></label>
          <label>Людей<input id="lead-count" type="number" min={0} defaultValue={1} /></label>
          <button className="ds-primary" type="button" onClick={() => {
            const nameField = document.getElementById("lead-name") as HTMLInputElement | null;
            const countField = document.getElementById("lead-count") as HTMLInputElement | null;
            const name = nameField?.value || "";
            const headcount = countField?.value || "0";
            act("add", { name, headcount });
            // The screen is no longer rebuilt after an add, so the form is cleared here.
            if (name.trim() && nameField && countField) {
              nameField.value = "";
              countField.value = "1";
            }
          }}>Открыть набор</button>
        </div>
      </section>
      <RiseList className="ds-kpis">
        <RiseItem className="ds-kpi"><span>Открыто</span><b>{data.openCount}</b></RiseItem>
        <RiseItem className="ds-kpi"><span>Закрыто</span><b>{data.closedCount}</b></RiseItem>
        <RiseItem className="ds-kpi"><span>Людей в открытых</span><b>{data.headcount}</b></RiseItem>
      </RiseList>
      {data.projects.length ? (
        <section className="ds-panel">
          <h2>Людей по проектам</h2>
          <ChartContainer config={chartConfig} label="Людей по проектам">
            <BarChart data={data.projects} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--ws-chart-grid)" />
              <XAxis dataKey="name" tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} width={32} tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
              <ChartTooltip animate={!calm} />
              <Bar dataKey="headcount" name="Людей" fill={chartColor("headcount")} radius={4} {...series} />
            </BarChart>
          </ChartContainer>
        </section>
      ) : null}
      <section className="ds-panel">
        <div className="ds-table-wrap">
          <table>
            <thead><tr><th>Проект</th><th>Людей</th><th>Набор</th><th></th></tr></thead>
            <tbody>
              {data.projects.length ? data.projects.map((project) => (
                <tr key={project.id}>
                  <td>{project.name}</td>
                  <td><CountField project={project} /></td>
                  <td><input type="checkbox" data-lead-open={project.id} checked={project.open} onChange={(event) => act("open", { id: project.id, open: event.target.checked })} aria-label={`Набор ${project.name}`} /></td>
                  <td>{project.open ? "открыт" : "закрыт"}</td>
                </tr>
              )) : <tr><td colSpan={4}>Открытых проектов пока нет</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
