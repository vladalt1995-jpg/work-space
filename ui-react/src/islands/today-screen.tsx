import { useEffect, useState, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { Badge } from "../stripe/components/Badge";
import { Button } from "../stripe/components/Button";
import { Card } from "../stripe/components/Card";
import { Metric } from "../stripe/components/Metric";
import { ChartContainer, ChartTooltip, chartColor, useSeriesMotion, type ChartConfig } from "../stripe/charts/chart";
import { RiseItem, RiseList, Swap, useCalmMotion } from "../stripe/motion/primitives";
import "./today.css";

type Person = {
  id: string;
  name: string;
  project: string;
  phone: string;
  status: string;
  hint: string;
  forward?: boolean;
  k?: number;
  when?: string;
  days?: number;
  messenger?: string;
  color?: string;
};
type TaskRow = {
  id: string;
  title: string;
  candId: string;
  done?: boolean;
  candName?: string;
  candMissing?: boolean;
  project?: string;
  whenLabel?: string;
  late?: boolean;
};
type TodaySnapshot = {
  calls: Person[];
  exits: Person[];
  stale: Person[];
  mig: { id: string; name: string; project: string; position: string }[];
  gaps: { project: string; label: string }[];
  funnel: { status: string; count: number; color?: string }[];
  kpis: { calls: number; exitsToday: number; exitsLate: number; mig: number; open: number; new14: number };
  tasks: { total: number; rows: TaskRow[] };
  internships: { id: string; name: string; project: string; day: string; time: string; waiting: boolean }[];
  internshipMore: number;
  series?: number[];
  expanded?: { calls?: boolean; exits?: boolean; mig?: boolean };
  summary?: { open: number; tasks: number; staff: number; projects: number };
};
type CardSnapshot = {
  id: string;
  name: string;
  project: string;
  status: string;
  phone: string;
  recruiter?: string;
  hint: string;
  forward: string[];
  chronology: { at: string; text: string; when?: string }[];
  tasks: { id: string; title: string }[];
};

const emptyToday: TodaySnapshot = {
  calls: [], exits: [], stale: [], mig: [], gaps: [], funnel: [],
  kpis: { calls: 0, exitsToday: 0, exitsLate: 0, mig: 0, open: 0, new14: 0 },
  tasks: { total: 0, rows: [] }, internships: [], internshipMore: 0,
  series: [], expanded: {}, summary: { open: 0, tasks: 0, staff: 0, projects: 0 },
};

type Host = Window & {
  workSpaceTodaySnapshot?: () => TodaySnapshot;
  workSpaceCardSnapshot?: (id: string) => CardSnapshot | null;
  workSpaceTodayAct?: (id: string, action: string) => void;
  workSpaceTodayOps?: (id: string, action: string) => void;
  workSpaceOpenCard?: (id: string) => void;
  workSpaceOpenTab?: (name: string, status?: string) => void;
  workSpaceOpenStaff?: (id: string) => void;
  workSpaceTodayExpand?: (key: string) => void;
  workSpaceReactCard?: string;
};

function page() {
  const host = window as Host;
  return {
    today: () => { try { return host.workSpaceTodaySnapshot?.() || emptyToday; } catch { return emptyToday; } },
    card: (id: string) => { try { return host.workSpaceCardSnapshot?.(id) || null; } catch { return null; } },
    act: (id: string, action: string) => host.workSpaceTodayAct?.(id, action),
    ops: (id: string, action: string) => host.workSpaceTodayOps?.(id, action),
    open: (id: string) => host.workSpaceOpenCard?.(id),
    tab: (name: string, status?: string) => host.workSpaceOpenTab?.(name, status),
    staff: (id: string) => host.workSpaceOpenStaff?.(id),
    expand: (key: string) => host.workSpaceTodayExpand?.(key),
    kept: () => host.workSpaceReactCard || "",
  };
}

const labels: Record<string, string> = { contacted: "Связались", "waiting-docs": "Ждём документ" };
const intakeConfig = { value: { label: "Новые", color: "var(--ws-chart-1)" } } satisfies ChartConfig;
const funnelConfig = { count: { label: "Кандидаты", color: "var(--ws-chart-1)" } } satisfies ChartConfig;

function meta(person: Person): string {
  return [person.project, person.phone, person.messenger].filter(Boolean).join(" · ");
}

function Due({ person, late, today, later }: { person: Person; late: string; today: string; later: string }) {
  if (person.k === 0) return <Badge tone="danger">{late}{person.when ? ` · ${person.when}` : ""}</Badge>;
  if (person.k === 1) return <Badge tone="warning">{today}</Badge>;
  return <Badge>{later}</Badge>;
}

function intakePoints(values: number[]): { day: string; value: number }[] {
  const end = new Date();
  end.setHours(12, 0, 0, 0);
  return values.map((value, index) => {
    const date = new Date(end);
    date.setDate(end.getDate() - (values.length - 1 - index));
    return { day: date.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }), value };
  });
}

function IntakeChart({ values }: { values?: number[] }) {
  const calm = useCalmMotion();
  const series = useSeriesMotion();
  if (!values || values.length < 2) return <p className="ws-today-note">За 14 дней новых записей нет.</p>;
  return (
    <ChartContainer config={intakeConfig} label="Новые кандидаты за 14 дней">
      <AreaChart data={intakePoints(values)} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--ws-chart-grid)" />
        <XAxis dataKey="day" interval="preserveStartEnd" tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} />
        <ChartTooltip animate={!calm} />
        <Area dataKey="value" name="Новые" type="monotone" stroke={chartColor("value")} fill={chartColor("value")} fillOpacity={0.12} strokeWidth={2} dot={false} {...series} />
      </AreaChart>
    </ChartContainer>
  );
}

function FunnelChart({ funnel, onOpen }: { funnel: TodaySnapshot["funnel"]; onOpen: (status: string) => void }) {
  const calm = useCalmMotion();
  const series = useSeriesMotion();
  if (!funnel.length) return <p className="ws-today-note">Воронка пока пустая.</p>;
  return (
    <>
      <ChartContainer config={funnelConfig} label="Воронка кандидатов по статусам">
        <BarChart data={funnel} layout="vertical" margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--ws-chart-grid)" />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="status" width={112} tickLine={false} axisLine={false} />
          <ChartTooltip animate={!calm} />
          <Bar dataKey="count" name="Кандидаты" radius={4} {...series}>
            {funnel.map((item) => <Cell key={item.status} fill={item.color || chartColor("count")} />)}
          </Bar>
        </BarChart>
      </ChartContainer>
      <div className="ws-today-legend">
        {funnel.map((item) => (
          <Button key={item.status} variant="ghost" onClick={() => onOpen(item.status)}>
            <i className="ws-dot" style={item.color ? { background: item.color } : undefined} aria-hidden="true" />
            {item.status}
            <b>{item.count}</b>
          </Button>
        ))}
      </div>
    </>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <Card className="ws-today-card" title={title} action={count ? <Badge tone="warning">{count}</Badge> : undefined}>
      {count ? children : <p className="ws-today-note">{empty}</p>}
    </Card>
  );
}

function TaskList({ data }: { data: TodaySnapshot }) {
  const tasks = data.tasks || { total: 0, rows: [] };
  return (
    <Card className="ws-today-card" title="Задачи и следующие действия" action={<Button variant="primary" data-new-task="">Добавить задачу</Button>}>
      {tasks.rows.length ? (
        <RiseList>
          {tasks.rows.map((task) => (
            <RiseItem className="ws-today-row titem" key={task.id}>
              <input type="checkbox" data-taskdone={task.id} defaultChecked={!!task.done} aria-label={`Выполнено: ${task.title}`} />
              <div className="ws-today-who">
                <Button className="ws-today-name" variant="ghost" data-edit-task={task.id}>{task.title}</Button>
                <div className="ws-today-meta">
                  {task.candName ? <Button className="ws-today-name" variant="ghost" data-native-cand={task.candId}>{task.candName}</Button> : null}
                  {task.candMissing ? "Кандидат удалён" : null}
                  {task.project ? ` · ${task.project}` : null}
                  {task.whenLabel ? ` · ${task.whenLabel}` : null}
                </div>
              </div>
              {task.done ? <Badge tone="success">Выполнено</Badge> : null}
              {task.late ? <Badge tone="danger">Просрочено</Badge> : null}
              {task.done ? null : <Button data-taskdelay={task.id}>Завтра</Button>}
              <Button variant="ghost" data-taskdelete={task.id} aria-label={`Удалить задачу: ${task.title}`}>×</Button>
            </RiseItem>
          ))}
        </RiseList>
      ) : <p className="ws-today-note">Активных задач пока нет. Добавьте задачу или назначьте следующее действие из карточки кандидата.</p>}
      {tasks.total > 12 ? <Button data-all-tasks="">Все активные задачи ({tasks.total})</Button> : null}
    </Card>
  );
}

export function TodayScreen() {
  const api = page();
  const [data, setData] = useState<TodaySnapshot>(api.today);
  const [card, setCard] = useState<CardSnapshot | null>(() => {
    const kept = api.kept();
    return kept ? api.card(kept) : null;
  });
  const summary = data.summary || emptyToday.summary!;

  function load(nextCard = api.kept()): void {
    setData(api.today());
    setCard(nextCard ? api.card(nextCard) : null);
  }

  useEffect(() => {
    const onScreen = () => load();
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);

  function openPerson(id: string): void {
    (window as Host).workSpaceReactCard = id;
    setCard(api.card(id));
  }

  function closeCard(): void {
    (window as Host).workSpaceReactCard = "";
    setCard(null);
  }

  const detail = card ? (
        <Card className="ws-today-card">
          <div className="ws-actions">
            <Button onClick={closeCard}>К сегодня</Button>
            <Button onClick={() => api.open(card.id)}>Все поля</Button>
          </div>
          <h2>{card.name}</h2>
          <p className="ws-today-meta">{[card.project, card.status, card.phone].filter(Boolean).join(" · ")}</p>
          {card.recruiter ? <p className="ws-today-meta">Рекрутер: {card.recruiter}</p> : null}
          <p className="ws-today-note">{card.hint}</p>
          <div className="ws-actions">
            {card.forward.map((action) => (
              <Button key={action} variant="primary" onClick={() => { (window as Host).workSpaceReactCard = card.id; api.ops(card.id, action); }}>{labels[action] || action}</Button>
            ))}
          </div>
          <h2>Назначенные задачи</h2>
          {card.tasks.length ? card.tasks.map((task) => <p key={task.id}>{task.title}</p>) : <p className="ws-today-note">Нет активных задач</p>}
          <h2>Хронология</h2>
          {card.chronology.length ? (
            <ul className="ws-today-timeline">
              {card.chronology.map((row) => (
                <li key={row.at + row.text}><b>{row.text}</b>{row.when ? <span className="ws-today-meta"> {row.when}</span> : null}</li>
              ))}
            </ul>
          ) : <p className="ws-today-note">Новые действия появятся здесь.</p>}
        </Card>
  ) : null;

  function rows<T>(key: "calls" | "exits" | "mig", list: T[]): T[] {
    return data.expanded?.[key] ? list : list.slice(0, 15);
  }

  const queue = (
      <div className="ws-today">
        <header className="ws-page-head">
          <div>
            <h1>Сегодня</h1>
            <p>Очередь контактов, выходов и задач</p>
          </div>
        </header>
        <div className="ws-today-metrics">
          <Metric label="Кандидаты в работе" value={String(summary.open)} hint="Подбор и сопровождение" />
          <Metric label="Активные задачи" value={String(summary.tasks)} hint="На сегодня и далее" />
          <Metric label="Работают" value={String(summary.staff)} hint="Действующий штат" />
          <Metric label="Проекты" value={String(summary.projects)} hint="В рабочем пространстве" />
        </div>
        <dl className="ws-today-queue">
          <div><dt>Позвонить</dt><dd>{data.kpis.calls}</dd></div>
          <div><dt>Выходят сегодня</dt><dd>{data.kpis.exitsToday}</dd></div>
          <div className={data.kpis.exitsLate ? "is-alert" : undefined}><dt>Просрочен выход</dt><dd>{data.kpis.exitsLate}</dd></div>
          <div className={data.kpis.mig ? "is-alert" : undefined}><dt>Мигранты без договора</dt><dd>{data.kpis.mig}</dd></div>
          <div><dt>Кандидатов в работе</dt><dd>{data.kpis.open}</dd></div>
          <div><dt>Новых за 14 дней</dt><dd>{data.kpis.new14}</dd></div>
        </dl>
        <div className="ws-today-charts">
          <Card className="ws-today-card" title="Новые за 14 дней">
            <IntakeChart values={data.series} />
          </Card>
          <Card className="ws-today-card" title="Воронка сейчас">
            <FunnelChart funnel={data.funnel} onOpen={(status) => api.tab("cands", status)} />
          </Card>
        </div>
        <TaskList data={data} />
        {data.internships.length ? (
          <Card className="ws-today-card" title="Стажировки и ожидающие отметки">
            <RiseList>
              {data.internships.map((row) => (
                <RiseItem className="ws-today-row titem" key={row.id + row.day}>
                  <div className="ws-today-who">
                    <Button className="ws-today-name" variant="ghost" onClick={() => openPerson(row.id)}>{row.name}</Button>
                    <p className="ws-today-meta">{row.day} {row.time || "Без времени"} · {row.project}</p>
                  </div>
                  <Badge>{row.waiting ? "Ожидает результата" : "Назначена"}</Badge>
                </RiseItem>
              ))}
            </RiseList>
            {data.internshipMore ? <p className="ws-today-note">Всего ожидают отметки: {data.internships.length + data.internshipMore}. Остальные доступны в карточках кандидатов.</p> : null}
          </Card>
        ) : null}
        <div className="ws-today-grid">
          <Section title="Позвонить и связаться" count={data.calls.length} empty="Звонить сегодня некому ✓">
            <RiseList>
              {rows("calls", data.calls).map((person) => (
                <RiseItem className="ws-today-row titem" key={person.id}>
                  <div className="ws-today-who">
                    <Button className="ws-today-name" variant="ghost" onClick={() => openPerson(person.id)}>{person.name}</Button>
                    <div className="ws-today-meta">{meta(person)}</div>
                  </div>
                  <Due person={person} late="Просрочено" today="Сегодня" later="Недозвон" />
                  <span className="ws-today-meta">{person.hint}</span>
                  <Button title="Перенести контакт на завтра" onClick={() => api.act(person.id, "snooze")}>Завтра</Button>
                  <Button title="Убрать из списка; статус «Недозвон» сменится на «В работе»" onClick={() => api.act(person.id, "reached")}>Дозвонился</Button>
                  {person.forward ? (
                    <>
                      <Button onClick={() => api.ops(person.id, "contacted")}>Связались</Button>
                      <Button onClick={() => api.ops(person.id, "waiting-docs")}>Ждём документ</Button>
                    </>
                  ) : null}
                </RiseItem>
              ))}
            </RiseList>
            {!data.expanded?.calls && data.calls.length > 15 ? <Button onClick={() => api.expand("calls")}>Показать ещё {data.calls.length - 15}</Button> : null}
          </Section>
          <Section title="Выход на смену" count={data.exits.length} empty="Сегодня и завтра выходов нет. Дату можно указать в карточке кандидата («Плановый выход»).">
            <RiseList>
              {rows("exits", data.exits).map((person) => (
                <RiseItem className="ws-today-row titem" key={person.id}>
                  <div className="ws-today-who">
                    <Button className="ws-today-name" variant="ghost" onClick={() => openPerson(person.id)}>{person.name}</Button>
                    <div className="ws-today-meta">{meta(person)}</div>
                  </div>
                  <Due person={person} late="Просрочено" today="Сегодня" later="Завтра" />
                  {person.k !== undefined && person.k < 2 ? (
                    <>
                      <Button onClick={() => api.act(person.id, "hired")}>Вышел</Button>
                      <Button onClick={() => api.act(person.id, "unanswered")}>Недозвон</Button>
                    </>
                  ) : null}
                </RiseItem>
              ))}
            </RiseList>
            {!data.expanded?.exits && data.exits.length > 15 ? <Button onClick={() => api.expand("exits")}>Показать ещё {data.exits.length - 15}</Button> : null}
          </Section>
          <Section title="Мигранты без трудового договора" count={data.mig.length} empty="У всех работающих мигрантов оформлен договор ✓">
            <RiseList>
              {rows("mig", data.mig).map((person) => (
                <RiseItem className="ws-today-row titem" key={person.id}>
                  <div className="ws-today-who">
                    <Button className="ws-today-name" variant="ghost" onClick={() => api.staff(person.id)}>{person.name}</Button>
                    <div className="ws-today-meta">{[person.project, person.position].filter(Boolean).join(" · ")}</div>
                  </div>
                  <Badge tone="danger">нет договора</Badge>
                </RiseItem>
              ))}
            </RiseList>
            {!data.expanded?.mig && data.mig.length > 15 ? <Button onClick={() => api.expand("mig")}>Показать ещё {data.mig.length - 15}</Button> : null}
          </Section>
          <Section title="Не внесён ФОТ" count={data.gaps.length} empty="За последние 4 недели пропусков нет ✓">
            {data.gaps.slice(0, 8).map((gap) => (
              <div className="ws-today-row" key={gap.project + gap.label}><b>{gap.project}</b><div className="ws-today-meta">нет данных за {gap.label}</div></div>
            ))}
            {data.gaps.length ? <Button onClick={() => api.tab("fot")}>Открыть «ФОТ»</Button> : null}
          </Section>
          <Section title="Без движения 3+ дня" count={data.stale.length} empty="Все кандидаты в движении ✓">
            {data.stale.slice(0, 8).map((person) => (
              <div className="ws-today-row titem" key={person.id}>
                <Button className="ws-today-name" variant="ghost" onClick={() => openPerson(person.id)}>{person.name}</Button>
                <Badge><i className="ws-dot" style={person.color ? { background: person.color } : undefined} aria-hidden="true" />{person.status}</Badge>
                <span className="ws-today-meta">{person.days} дн.</span>
              </div>
            ))}
          </Section>
        </div>
      </div>
  );

  return <Swap viewKey={card ? card.id : "today"}>{detail || queue}</Swap>;
}
