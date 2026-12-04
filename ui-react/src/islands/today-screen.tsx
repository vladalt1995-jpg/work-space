import { useEffect, useState, type ReactNode } from "react";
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

function meta(person: Person): string {
  return [person.project, person.phone, person.messenger].filter(Boolean).join(" · ");
}

function Due({ person, late, today, later }: { person: Person; late: string; today: string; later: string }) {
  if (person.k === 0) return <span className="ds-chip late">{late}{person.when ? ` · ${person.when}` : ""}</span>;
  if (person.k === 1) return <span className="ds-chip today">{today}</span>;
  return <span className="ds-chip">{later}</span>;
}

function Spark({ values }: { values?: number[] }) {
  if (!values || values.length < 2 || !values.some((value) => value > 0)) return null;
  const width = 86;
  const height = 30;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const x = (index: number) => 2 + index * (width - 4) / (values.length - 1);
  const y = (value: number) => height - 3 - (value - min) / span * (height - 8);
  const last = values.length - 1;
  return (
    <svg className="ds-spark" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ")} />
      <circle cx={x(last).toFixed(1)} cy={y(values[last]).toFixed(1)} r="2.6" />
    </svg>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <section className="ds-panel">
      <div className="ds-head">
        <h2>{title}</h2>
        {count ? <span className="ds-chip today">{count}</span> : null}
      </div>
      {count ? children : <p className="ds-muted">{empty}</p>}
    </section>
  );
}

function TaskList({ data }: { data: TodaySnapshot }) {
  const tasks = data.tasks || { total: 0, rows: [] };
  return (
    <section className="ds-panel">
      <div className="ds-head">
        <h2>Задачи и следующие действия</h2>
        <button className="ds-primary" type="button" data-new-task="">Добавить задачу</button>
      </div>
      {tasks.rows.length ? tasks.rows.map((task) => (
        <div className="ds-row titem" key={task.id}>
          <input type="checkbox" data-taskdone={task.id} defaultChecked={!!task.done} aria-label={`Выполнено: ${task.title}`} />
          <div className="ds-who">
            <button className="ds-quiet ds-name" type="button" data-edit-task={task.id}>{task.title}</button>
            <div className="ds-muted">
              {task.candName ? <button className="ds-quiet" type="button" data-native-cand={task.candId}>{task.candName}</button> : null}
              {task.candMissing ? "Кандидат удалён" : null}
              {task.project ? ` · ${task.project}` : null}
              {task.whenLabel ? ` · ${task.whenLabel}` : null}
            </div>
          </div>
          {task.done ? <span className="ds-chip ok">Выполнено</span> : null}
          {task.late ? <span className="ds-chip late">Просрочено</span> : null}
          {task.done ? null : <button type="button" data-taskdelay={task.id}>Завтра</button>}
          <button type="button" data-taskdelete={task.id} aria-label={`Удалить задачу: ${task.title}`}>×</button>
        </div>
      )) : <p className="ds-muted">Активных задач пока нет. Добавьте задачу или назначьте следующее действие из карточки кандидата.</p>}
      {tasks.total > 12 ? <button type="button" data-all-tasks="">Все активные задачи ({tasks.total})</button> : null}
    </section>
  );
}

export function TodayScreen() {
  const api = page();
  const [data, setData] = useState<TodaySnapshot>(emptyToday);
  const [card, setCard] = useState<CardSnapshot | null>(null);
  const summary = data.summary || emptyToday.summary!;

  function load(nextCard = api.kept()): void {
    setData(api.today());
    setCard(nextCard ? api.card(nextCard) : null);
  }

  useEffect(() => {
    load();
    const onScreen = () => load();
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);

  function openPerson(id: string): void {
    (window as Host).workSpaceReactCard = id;
    setCard(api.card(id));
  }

  if (card) {
    return (
      <section className="ds-panel">
        <div className="ds-actions">
          <button type="button" onClick={() => { (window as Host).workSpaceReactCard = ""; setCard(null); }}>К сегодня</button>
          <button type="button" onClick={() => api.open(card.id)}>Все поля</button>
        </div>
        <h2>{card.name}</h2>
        <p className="ds-muted">{[card.project, card.status, card.phone].filter(Boolean).join(" · ")}</p>
        {card.recruiter ? <p className="ds-muted">Рекрутер: {card.recruiter}</p> : null}
        <p className="ds-muted">{card.hint}</p>
        <div className="ds-actions">
          {card.forward.map((action) => (
            <button key={action} type="button" onClick={() => { (window as Host).workSpaceReactCard = card.id; api.ops(card.id, action); }}>{labels[action] || action}</button>
          ))}
        </div>
        <h2>Назначенные задачи</h2>
        {card.tasks.length ? card.tasks.map((task) => <p key={task.id}>{task.title}</p>) : <p className="ds-muted">Нет активных задач</p>}
        <h2>Хронология</h2>
        {card.chronology.length ? card.chronology.map((row) => (
          <p key={row.at + row.text}><b>{row.text}</b>{row.when ? <span className="ds-muted"> {row.when}</span> : null}</p>
        )) : <p className="ds-muted">Новые действия появятся здесь.</p>}
      </section>
    );
  }

  function rows<T>(key: "calls" | "exits" | "mig", list: T[]): T[] {
    return data.expanded?.[key] ? list : list.slice(0, 15);
  }

  return (
    <div>
      <div className="ds-kpis">
        <div className="ds-kpi"><span>Кандидаты в работе</span><b>{summary.open}</b><small className="ds-muted">Подбор и сопровождение</small></div>
        <div className="ds-kpi"><span>Активные задачи</span><b>{summary.tasks}</b><small className="ds-muted">На сегодня и далее</small></div>
        <div className="ds-kpi"><span>Работают</span><b>{summary.staff}</b><small className="ds-muted">Действующий штат</small></div>
        <div className="ds-kpi"><span>Проекты</span><b>{summary.projects}</b><small className="ds-muted">В рабочем пространстве</small></div>
      </div>
      <div className="ds-queue">
        <div className="ds-kpi"><span>Позвонить</span><b>{data.kpis.calls}</b></div>
        <div className="ds-kpi"><span>Выходят сегодня</span><b>{data.kpis.exitsToday}</b></div>
        <div className="ds-kpi"><span>Просрочен выход</span><b className={data.kpis.exitsLate ? "ds-alert" : ""}>{data.kpis.exitsLate}</b></div>
        <div className="ds-kpi"><span>Мигранты без договора</span><b className={data.kpis.mig ? "ds-alert" : ""}>{data.kpis.mig}</b></div>
        <div className="ds-kpi"><span>Кандидатов в работе</span><b>{data.kpis.open}</b></div>
        <div className="ds-kpi"><span>Новых за 14 дней</span><b>{data.kpis.new14}</b><Spark values={data.series} /></div>
      </div>
      <TaskList data={data} />
      {data.internships.length ? (
        <section className="ds-panel">
          <h2>Стажировки и ожидающие отметки</h2>
          {data.internships.map((row) => (
            <div className="ds-row titem" key={row.id + row.day}>
              <div className="ds-who">
                <button className="ds-quiet ds-name" type="button" onClick={() => openPerson(row.id)}>{row.name}</button>
                <p className="ds-muted">{row.day} {row.time || "Без времени"} · {row.project}</p>
              </div>
              <span className="ds-chip">{row.waiting ? "Ожидает результата" : "Назначена"}</span>
            </div>
          ))}
          {data.internshipMore ? <p className="ds-muted">Всего ожидают отметки: {data.internships.length + data.internshipMore}. Остальные доступны в карточках кандидатов.</p> : null}
        </section>
      ) : null}
      <div className="ds-grid">
        <Section title="Позвонить и связаться" count={data.calls.length} empty="Звонить сегодня некому ✓">
          {rows("calls", data.calls).map((person) => (
            <div className="ds-row titem" key={person.id}>
              <div className="ds-who">
                <button className="ds-quiet ds-name" type="button" onClick={() => openPerson(person.id)}>{person.name}</button>
                <div className="ds-muted">{meta(person)}</div>
              </div>
              <Due person={person} late="Просрочено" today="Сегодня" later="Недозвон" />
              <span className="ds-muted">{person.hint}</span>
              <button type="button" title="Перенести контакт на завтра" onClick={() => api.act(person.id, "snooze")}>Завтра</button>
              <button type="button" title="Убрать из списка; статус «Недозвон» сменится на «В работе»" onClick={() => api.act(person.id, "reached")}>Дозвонился</button>
              {person.forward ? (
                <>
                  <button type="button" onClick={() => api.ops(person.id, "contacted")}>Связались</button>
                  <button type="button" onClick={() => api.ops(person.id, "waiting-docs")}>Ждём документ</button>
                </>
              ) : null}
            </div>
          ))}
          {!data.expanded?.calls && data.calls.length > 15 ? <button type="button" onClick={() => api.expand("calls")}>Показать ещё {data.calls.length - 15}</button> : null}
        </Section>
        <Section title="Выход на смену" count={data.exits.length} empty="Сегодня и завтра выходов нет. Дату можно указать в карточке кандидата («Плановый выход»).">
          {rows("exits", data.exits).map((person) => (
            <div className="ds-row titem" key={person.id}>
              <div className="ds-who">
                <button className="ds-quiet ds-name" type="button" onClick={() => openPerson(person.id)}>{person.name}</button>
                <div className="ds-muted">{meta(person)}</div>
              </div>
              <Due person={person} late="Просрочено" today="Сегодня" later="Завтра" />
              {person.k !== undefined && person.k < 2 ? (
                <>
                  <button type="button" onClick={() => api.act(person.id, "hired")}>Вышел</button>
                  <button type="button" onClick={() => api.act(person.id, "unanswered")}>Недозвон</button>
                </>
              ) : null}
            </div>
          ))}
          {!data.expanded?.exits && data.exits.length > 15 ? <button type="button" onClick={() => api.expand("exits")}>Показать ещё {data.exits.length - 15}</button> : null}
        </Section>
        <Section title="Мигранты без трудового договора" count={data.mig.length} empty="У всех работающих мигрантов оформлен договор ✓">
          {rows("mig", data.mig).map((person) => (
            <div className="ds-row titem" key={person.id}>
              <div className="ds-who">
                <button className="ds-quiet ds-name" type="button" onClick={() => api.staff(person.id)}>{person.name}</button>
                <div className="ds-muted">{[person.project, person.position].filter(Boolean).join(" · ")}</div>
              </div>
              <span className="ds-chip late">нет договора</span>
            </div>
          ))}
          {!data.expanded?.mig && data.mig.length > 15 ? <button type="button" onClick={() => api.expand("mig")}>Показать ещё {data.mig.length - 15}</button> : null}
        </Section>
        <Section title="Не внесён ФОТ" count={data.gaps.length} empty="За последние 4 недели пропусков нет ✓">
          {data.gaps.slice(0, 8).map((gap) => (
            <div className="ds-row" key={gap.project + gap.label}><b>{gap.project}</b><div className="ds-muted">нет данных за {gap.label}</div></div>
          ))}
          {data.gaps.length ? <button type="button" onClick={() => api.tab("fot")}>Открыть «ФОТ»</button> : null}
        </Section>
        <Section title="Без движения 3+ дня" count={data.stale.length} empty="Все кандидаты в движении ✓">
          {data.stale.slice(0, 8).map((person) => (
            <div className="ds-row titem" key={person.id}>
              <button className="ds-quiet ds-name" type="button" onClick={() => openPerson(person.id)}>{person.name}</button>
              <span className="ds-chip"><i className="ds-dot" style={person.color ? { background: person.color } : undefined} aria-hidden="true" />{person.status}</span>
              <span className="ds-muted ds-num">{person.days} дн.</span>
            </div>
          ))}
        </Section>
        <section className="ds-panel">
          <h2>Воронка сейчас</h2>
          <div className="ds-actions">
            {data.funnel.map((item) => (
              <button key={item.status} className="ds-chip" type="button" onClick={() => api.tab("cands", item.status)}>
                <i className="ds-dot" style={item.color ? { background: item.color } : undefined} aria-hidden="true" />
                <b className="ds-num">{item.count}</b>{item.status}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
