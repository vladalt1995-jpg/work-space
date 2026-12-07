import { Fragment, useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { platform } from "../bridge/platform";
import { Button } from "../stripe/components/Button";
import { Card } from "../stripe/components/Card";
import { Metric } from "../stripe/components/Metric";
import { Select } from "../stripe/components/Select";
import { Table } from "../stripe/components/Table";
import { ChartContainer, ChartTooltip, chartColor, useSeriesMotion, type ChartConfig } from "../stripe/charts/chart";
import { useCalmMotion } from "../stripe/motion/primitives";
import type { FotSnapshot } from "./fot-read";
import "./fot.css";

type PeriodRow = { id: string; project: string; fact: number };
type Period = {
  key: string;
  label: string;
  days: number;
  sumLabel: string;
  change: string;
  open: boolean;
  rows: PeriodRow[];
};
type Share = { project: string; fact: number; factLabel: string; share: string };
type Point = { label: string; fact: number; hint: string };

export type FotScreenSnapshot = FotSnapshot & {
  rule: "start" | "end";
  chartRange: string;
  chartMode: "period" | "month";
  projects: string[];
  kpis: { title: string; totalLabel: string; periods: number; coveredLabel: string; averageLabel: string };
  scope: {
    records: number;
    periods: number;
    totalLabel: string;
    shown: number;
    all: number;
    active: boolean;
    monthLabel: string;
    project: string;
    hidden: boolean;
  };
  periods: Period[];
  shares: Share[];
  chart: { points: Point[]; recent: string; fromStart: string; startLabel: string };
  entry: { month: string; from: string; to: string; months: { value: string; label: string }[] };
};

type Draft = { project: string; from: string; to: string; fact: string; month: string };

type Host = Window & {
  workSpaceFotSnapshot?: () => FotScreenSnapshot;
  workSpaceFotAct?: (action: string, payload?: Record<string, unknown>) => void;
  workSpaceFotDescribe?: (from: string, to: string) => string;
  workSpaceFotWeek?: (from: string) => { from: string; to: string } | null;
  workSpaceFotShift?: (from: string, days: number) => string;
  workSpaceFotBounds?: (month: string) => { from: string; to: string } | null;
  workSpaceFotAudit?: () => Promise<string>;
  workSpaceFotDownload?: (kind: string) => void;
};

const empty: FotScreenSnapshot = {
  month: "", choices: [{ value: "", label: "Все месяцы" }], count: 0, total: 0, all: 0,
  rows: [], staff: [], estimate: null, fact: 0, covered: 0, monthDays: 0, pipeline: 0,
  rule: "end", chartRange: "f", chartMode: "period", projects: [],
  kpis: { title: "Все периоды · ФОТ", totalLabel: "—", periods: 0, coveredLabel: "0", averageLabel: "—" },
  scope: { records: 0, periods: 0, totalLabel: "0,00 ₽", shown: 0, all: 0, active: false, monthLabel: "", project: "", hidden: false },
  periods: [], shares: [],
  chart: { points: [], recent: "", fromStart: "", startLabel: "" },
  entry: { month: "", from: "", to: "", months: [] },
};

const chartConfig: ChartConfig = { fact: { label: "ФОТ", color: "var(--ws-chart-1)" } };

function host(): Host { return window as Host; }

function read(): FotScreenSnapshot {
  const snap = host().workSpaceFotSnapshot?.();
  return snap?.kpis ? snap : empty;
}

function act(action: string, payload: Record<string, unknown> = {}): void {
  host().workSpaceFotAct?.(action, payload);
}

function compact(value: number): string {
  if (value >= 1e6) return (value / 1e6).toFixed(1).replace(".0", "").replace(".", ",") + " млн";
  if (value >= 1e3) return Math.round(value / 1e3) + " тыс";
  return String(Math.round(value));
}

function PayrollChart({ points, label, calm }: { points: Point[]; label: string; calm: boolean }) {
  const series = useSeriesMotion();
  if (!points.length) return <p className="ws-fot-note">Нет данных для графика.</p>;
  return (
    <ChartContainer config={chartConfig} label={label}>
      <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--ws-chart-grid)" />
        <XAxis dataKey="label" tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis width={56} tickFormatter={compact} tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
        <ChartTooltip animate={!calm} />
        <Area dataKey="fact" name="ФОТ" type="monotone" stroke={chartColor("fact")} fill={chartColor("fact")} fillOpacity={0.16} strokeWidth={2} {...series} />
      </AreaChart>
    </ChartContainer>
  );
}

export function FotScreen() {
  const calm = useCalmMotion();
  const series = useSeriesMotion();
  const [data, setData] = useState<FotScreenSnapshot>(read);
  const [draft, setDraft] = useState<Draft>(() => ({ project: "", from: data.entry.from, to: data.entry.to, fact: "", month: data.entry.month }));
  const [audit, setAudit] = useState("");
  const [auditing, setAuditing] = useState(false);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    platform<{ visible?: boolean }>("fotComposition").then((result) => {
      if (typeof result?.visible === "boolean") setOpen(result.visible);
    }).catch(() => undefined);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);

  const hint = host().workSpaceFotDescribe?.(draft.from, draft.to) || "";
  const scope = data.scope;
  const scopeText = `Показано ${scope.shown} из ${scope.all} записей.`
    + (scope.active ? ` Действуют фильтры${scope.monthLabel ? ": " + scope.monthLabel : ""}${scope.project ? " · " + scope.project : ""}.` : " Открыты все месяцы и проекты.")
    + (scope.hidden ? " Остальные записи скрыты фильтрами." : "");
  const closed = data.monthDays > 0 && data.covered >= data.monthDays;
  const estimate = data.estimate == null ? "недостаточно внесённых дней" : data.estimate.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₽";

  return (
    <div className="ws-fot">
      <header className="ws-page-head">
        <div>
          <h1>ФОТ</h1>
          <p className="ws-fot-note">В базе: {scope.records} записей ФОТ · периодов: {scope.periods} · <span className="ws-num">{scope.totalLabel}</span></p>
          <p className="ws-fot-note">{scopeText}</p>
        </div>
        <div className="ws-fot-actions">
          {scope.active ? <Button onClick={() => act("reset")}>Сбросить фильтры</Button> : null}
          <Button disabled={auditing} onClick={() => {
            setAuditing(true);
            setAudit("Сверяем…");
            host().workSpaceFotAudit?.().then((text) => setAudit(text)).catch((error: unknown) => {
              setAudit("Сверка не выполнена: " + (error instanceof Error ? error.message : String(error)));
            }).finally(() => setAuditing(false));
          }}>{auditing ? "Сверяем…" : "Сверить данные"}</Button>
        </div>
      </header>
      {audit ? <p className="ws-fot-note" role="status">{audit}</p> : null}

      <div className="ws-fot-metrics">
        <Metric label={data.kpis.title} value={data.kpis.totalLabel} />
        <Metric label="Внесено периодов" value={String(data.kpis.periods)} />
        <Metric label={data.month ? "Покрыто дней месяца" : "Покрыто дней"} value={data.kpis.coveredLabel} />
        <Metric label="Среднее в день" value={data.kpis.averageLabel} />
      </div>

      <Card title="Внести ФОТ за период">
        <div className="ws-fot-form">
          <label className="ws-field">Проект
            <input className="ws-input" list="fot-projects" value={draft.project} onChange={(event) => setDraft({ ...draft, project: event.target.value })} />
          </label>
          <Select label="Календарный месяц" name="fot-entry-month" value={draft.month} options={data.entry.months} onChange={(event) => {
            const month = event.target.value;
            const bounds = host().workSpaceFotBounds?.(month);
            setDraft({ ...draft, month, from: bounds?.from || draft.from, to: bounds?.to || draft.to });
          }} />
          <label className="ws-field">Период с
            <input className="ws-input" type="date" value={draft.from} onChange={(event) => {
              const from = event.target.value;
              const to = from && (!draft.to || draft.to < from) ? (host().workSpaceFotShift?.(from, 6) || from) : draft.to;
              setDraft({ ...draft, from, to });
            }} />
          </label>
          <label className="ws-field">по (включительно)
            <input className="ws-input" type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
          </label>
          <label className="ws-field">ФОТ, ₽
            <input className="ws-input ws-fot-amount" type="number" min="0" value={draft.fact} onChange={(event) => setDraft({ ...draft, fact: event.target.value })} />
          </label>
        </div>
        <div className="ws-fot-actions">
          <Button title="Подставить понедельник–воскресенье для даты «с»" onClick={() => {
            const week = host().workSpaceFotWeek?.(draft.from);
            if (week) setDraft({ ...draft, from: week.from, to: week.to });
          }}>Пн–вс</Button>
          <Button variant="primary" onClick={() => act("add", draft)}>Добавить</Button>
        </div>
        {hint ? <p className="ws-fot-note">{hint}</p> : null}
        <datalist id="fot-projects">{data.projects.map((project) => <option key={project} value={project} />)}</datalist>
      </Card>

      <Card title="Фильтры">
        <div className="ws-fot-filters">
          <Select label="Месяц" name="fot-month" value={data.month} options={data.choices} onChange={(event) => act("month", { month: event.target.value })} />
          <Select label="Проект" name="fot-project" value={scope.project} options={[{ value: "", label: "Все" }, ...data.projects.map((project) => ({ value: project, label: project }))]} onChange={(event) => act("project", { project: event.target.value })} />
          <Select label="Период на стыке месяцев относится к месяцу" name="fot-rule" value={data.rule} options={[{ value: "end", label: "даты окончания" }, { value: "start", label: "даты начала" }]} onChange={(event) => act("rule", { rule: event.target.value })} />
          <Select label="Период графика" name="fot-range" value={data.chartRange} options={[{ value: "f", label: "Как в фильтре выше" }, { value: "12", label: "Последние 12 периодов" }, { value: "all", label: "Всё время" }]} onChange={(event) => act("chartRange", { range: event.target.value })} />
        </div>
        <div className="ws-fot-actions">
          <Button onClick={() => act("all")}>Все периоды</Button>
          <Select label="Вид" name="fot-chart" value={data.chartMode} options={[{ value: "period", label: "По периодам" }, { value: "month", label: "По месяцам" }]} onChange={(event) => act("chartMode", { mode: event.target.value })} />
        </div>
      </Card>

      <div className="ws-fot-charts">
        <Card title="Динамика ФОТ">
          <PayrollChart calm={calm} points={data.chart.points} label={data.chartMode === "month" ? "График ФОТ по месяцам" : "График ФОТ по периодам"} />
          {data.chart.recent ? (
            <p className="ws-fot-note ws-num">Последний к предыдущему: {data.chart.recent}. С начала графика{data.chart.startLabel ? " (" + data.chart.startLabel + ")" : ""}: {data.chart.fromStart}.</p>
          ) : null}
          <p className="ws-fot-note">{data.chartMode === "month"
            ? "Каждая точка — один месяц: сумма ФОТ по всем проектам. Суммы только показываются."
            : "Каждая точка — один внесённый период, подпись по оси — дата его начала."}</p>
        </Card>
        {data.shares.length > 1 ? (
          <Card title="ФОТ по складам">
            <ChartContainer config={chartConfig} label="ФОТ по складам">
              <BarChart data={data.shares} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--ws-chart-grid)" />
                <XAxis dataKey="project" tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis width={56} tickFormatter={compact} tick={{ fill: "var(--ws-text-tertiary)", fontSize: 11 }} tickLine={false} axisLine={false} />
                <ChartTooltip animate={!calm} />
                <Bar dataKey="fact" name="ФОТ" fill={chartColor("fact")} radius={4} {...series} />
              </BarChart>
            </ChartContainer>
          </Card>
        ) : null}
      </div>

      <Card title="Внесённые периоды">
        <div className="ws-table-wrap">
          <table className="ws-table">
            <caption className="ws-sr">Внесённые периоды</caption>
            <thead>
              <tr>
                <th>Период</th><th>Проект</th><th className="num">ФОТ</th><th>К пред. периоду</th><th></th>
              </tr>
            </thead>
            <tbody>
              {data.periods.length ? data.periods.map((period) => (
                <Fragment key={period.key}>
                  <tr className="ws-fot-period">
                    <td>{period.label} <span className="ws-fot-note">({period.days} дн.)</span></td>
                    <td>Итого за период</td>
                    <td className="num">{period.sumLabel}</td>
                    <td className="ws-num">{period.change}</td>
                    <td><Button onClick={() => act("togglePeriod", { key: period.key })}>{period.open ? "Скрыть" : "Проекты"}</Button></td>
                  </tr>
                  {period.open ? period.rows.map((row) => (
                    <tr key={row.id}>
                      <td></td>
                      <td>{row.project}</td>
                      <td className="num"><input className="ws-input ws-fot-amount" type="number" aria-label={`ФОТ ${row.project}`} defaultValue={row.fact} onBlur={(event) => {
                        // Leaving the field untouched must not rewrite the stored amount.
                        if (event.target.value !== event.target.defaultValue) act("fact", { id: row.id, fact: event.target.value });
                      }} /></td>
                      <td></td>
                      <td><Button aria-label={`Удалить ${row.project}`} onClick={() => act("delete", { id: row.id })}>×</Button></td>
                    </tr>
                  )) : null}
                </Fragment>
              )) : (
                <tr><td colSpan={5}>Нет записей ФОТ за этот период. Выберите другой месяц или внесите ФОТ в форме выше.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="По проектам за выбранный период">
        {data.shares.length ? (
          <Table
            caption="Доля проектов"
            rows={data.shares}
            getRowKey={(row) => row.project}
            columns={[
              { key: "project", header: "Проект", render: (row) => row.project },
              { key: "fact", header: "ФОТ", align: "right", render: (row) => <span className="ws-num">{row.factLabel}</span> },
              { key: "share", header: "Доля", align: "right", render: (row) => <span className="ws-num">{row.share}</span> },
            ]}
          />
        ) : <p className="ws-fot-note">Нет данных</p>}
      </Card>

      {data.month ? (
        <Card title="Оценка до конца месяца" action={<Button aria-expanded={open} onClick={() => {
          const visible = !open;
          setOpen(visible);
          platform("fotComposition", { visible }).catch(() => undefined);
        }}>{open ? "Скрыть" : "Показать"}</Button>}>
          <p className="ws-fot-note">{closed ? "Месяц покрыт внесёнными периодами." : "Оценка продлевает уже внесённый ФОТ на оставшиеся дни этого месяца. Люди в подборе в рубли не переводятся."} Внесено <span className="ws-num">{data.fact.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽</span> за {data.covered} из {data.monthDays} дн. Оценка: <span className="ws-num">{estimate}</span>. В штате по этим проектам: {data.staff.length}. В подборе: {data.pipeline}.</p>
          <p className="ws-fot-note">Оценка в базу не записывается.</p>
          <div className="ws-fot-actions">
            <Button onClick={() => host().workSpaceFotDownload?.("csv")}>Скачать CSV</Button>
            <Button onClick={() => host().workSpaceFotDownload?.("print")}>Страница для печати</Button>
          </div>
          {open ? (
            <>
              <p className="ws-fot-note">Суммы — внесённый ФОТ проекта, не личная выплата.</p>
              {data.rows.length ? (
                <Table caption="Состав месяца" rows={data.rows} getRowKey={(row) => row.project + row.from + row.to} columns={[
                  { key: "project", header: "Проект", render: (row) => row.project },
                  { key: "dates", header: "Даты", render: (row) => `${row.from} — ${row.to}` },
                  { key: "fact", header: "Сумма", align: "right", render: (row) => <span className="ws-num">{row.fact.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽</span> },
                ]} />
              ) : <p className="ws-fot-note">Нет сумм за месяц</p>}
              <h2 className="ws-card-title">Сотрудники</h2>
              {data.staff.length ? (
                <Table caption="Сотрудники" rows={data.staff} getRowKey={(row) => row.id} columns={[
                  { key: "name", header: "Имя", render: (row) => row.name || "Без имени" },
                  { key: "project", header: "Проект", render: (row) => `${row.project} · ${row.status}` },
                  { key: "card", header: "", align: "right", render: (row) => <Button onClick={() => act("staff", { id: row.id })}>Карточка</Button> },
                ]} />
              ) : <p className="ws-fot-note">В штате по этим проектам никого нет</p>}
            </>
          ) : <p className="ws-fot-note">Состав скрыт на этом Mac.</p>}
        </Card>
      ) : null}
    </div>
  );
}
