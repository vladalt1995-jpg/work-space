import { useEffect, useState, type ReactNode } from "react";

type Person = { id: string; name: string; project: string; phone: string; status: string; hint: string; forward?: boolean; k?: number; when?: string; days?: number };
type TodaySnapshot = {
  calls: Person[];
  exits: Person[];
  stale: Person[];
  mig: { id: string; name: string; project: string; position: string }[];
  gaps: { project: string; label: string }[];
  funnel: { status: string; count: number }[];
  kpis: { calls: number; exitsToday: number; exitsLate: number; mig: number; open: number; new14: number };
  tasks: { total: number; rows: { id: string; title: string; candId: string }[] };
  internships: { id: string; name: string; project: string; day: string; time: string; waiting: boolean }[];
  internshipMore: number;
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
  chronology: { at: string; text: string }[];
  tasks: { id: string; title: string }[];
};

const emptyToday: TodaySnapshot = {
  calls: [], exits: [], stale: [], mig: [], gaps: [], funnel: [],
  kpis: { calls: 0, exitsToday: 0, exitsLate: 0, mig: 0, open: 0, new14: 0 },
  tasks: { total: 0, rows: [] }, internships: [], internshipMore: 0,
};

function page(): { today: () => TodaySnapshot; card: (id: string) => CardSnapshot | null; act: (id: string, action: string) => void; ops: (id: string, action: string) => void; open: (id: string) => void; tab: (name: string, status?: string) => void; kept: () => string } {
  const host = window as Window & {
    workSpaceTodaySnapshot?: () => TodaySnapshot;
    workSpaceCardSnapshot?: (id: string) => CardSnapshot | null;
    workSpaceTodayAct?: (id: string, action: string) => void;
    workSpaceTodayOps?: (id: string, action: string) => void;
    workSpaceOpenCard?: (id: string) => void;
    workSpaceOpenTab?: (name: string, status?: string) => void;
    workSpaceReactCard?: string;
  };
  return {
    today: () => { try { return host.workSpaceTodaySnapshot?.() || emptyToday; } catch { return emptyToday; } },
    card: (id) => { try { return host.workSpaceCardSnapshot?.(id) || null; } catch { return null; } },
    act: (id, action) => host.workSpaceTodayAct?.(id, action),
    ops: (id, action) => host.workSpaceTodayOps?.(id, action),
    open: (id) => host.workSpaceOpenCard?.(id),
    tab: (name, status) => host.workSpaceOpenTab?.(name, status),
    kept: () => host.workSpaceReactCard || "",
  };
}

const labels: Record<string, string> = { contacted: "Связались", "waiting-docs": "Ждём документ" };

function meta(person: { project: string; phone: string }): string {
  return [person.project, person.phone].filter(Boolean).join(" · ");
}

function Due({ person, late, today, later }: { person: Person; late: string; today: string; later: string }) {
  if (person.k === 0) return <span className="tg r">{late}{person.when ? ` · ${person.when}` : ""}</span>;
  if (person.k === 1) return <span className="tg t">{today}</span>;
  return <span className="tg">{later}</span>;
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <div className="card">
      <h2>{title}{count ? <span className="tg t">{count}</span> : null}</h2>
      {count ? children : <p className="mu">{empty}</p>}
    </div>
  );
}

export function TodayScreen() {
  const api = page();
  const [data, setData] = useState<TodaySnapshot>(emptyToday);
  const [card, setCard] = useState<CardSnapshot | null>(null);
  const [more, setMore] = useState<Record<string, boolean>>({});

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
    (window as Window & { workSpaceReactCard?: string }).workSpaceReactCard = id;
    setCard(api.card(id));
  }

  if (card) {
    return (
      <div className="card">
        <div className="row">
          <button className="g" type="button" onClick={() => { (window as Window & { workSpaceReactCard?: string }).workSpaceReactCard = ""; setCard(null); }}>К сегодня</button>
          <button className="g" type="button" onClick={() => api.open(card.id)}>Все поля</button>
        </div>
        <h2>{card.name}</h2>
        <p className="mu">{[card.project, card.status, card.phone].filter(Boolean).join(" · ")}</p>
        {card.recruiter ? <p className="mu">Рекрутер: {card.recruiter}</p> : null}
        <p className="mu">{card.hint}</p>
        <div className="row">
          {card.forward.map((action) => (
            <button key={action} className="g s" type="button" onClick={() => { (window as Window & { workSpaceReactCard?: string }).workSpaceReactCard = card.id; api.ops(card.id, action); }}>{labels[action]}</button>
          ))}
        </div>
        <h2>Назначенные задачи</h2>
        {card.tasks.length ? card.tasks.map((task) => <p key={task.id}>{task.title}</p>) : <p className="mu">Нет активных задач</p>}
        <h2>Хронология</h2>
        {card.chronology.length ? card.chronology.map((row) => <p key={row.at + row.text}><b>{row.text}</b></p>) : <p className="mu">Новые действия появятся здесь.</p>}
      </div>
    );
  }

  function show<T>(key: string, rows: T[]): T[] {
    return more[key] ? rows : rows.slice(0, 15);
  }
  return (
    <div>
      <div className="kpis">
        <div className="kpi"><span>Позвонить</span><div>{data.kpis.calls}</div></div>
        <div className="kpi"><span>Выходят сегодня</span><div>{data.kpis.exitsToday}</div></div>
        <div className="kpi"><span>Просрочен выход</span><div className={data.kpis.exitsLate ? "neg" : ""}>{data.kpis.exitsLate}</div></div>
        <div className="kpi"><span>Мигранты без договора</span><div className={data.kpis.mig ? "neg" : ""}>{data.kpis.mig}</div></div>
        <div className="kpi"><span>Кандидатов в работе</span><div>{data.kpis.open}</div></div>
        <div className="kpi"><span>Новых за 14 дней</span><div>{data.kpis.new14}</div></div>
      </div>
      {data.tasks.total ? (
        <section className="card native-tasks">
          <h2>Задачи и следующие действия</h2>
          {data.tasks.rows.map((task) => <p key={task.id}>{task.title}</p>)}
          {data.tasks.total > 12 ? <button className="g" type="button" onClick={() => api.tab("tasks")}>Все активные задачи ({data.tasks.total})</button> : null}
        </section>
      ) : null}
      {data.internships.length ? (
        <section className="card">
          <h2>Стажировки и ожидающие отметки</h2>
          {data.internships.map((row) => (
            <div className="titem" key={row.id + row.day}>
              <button className="nm" type="button" onClick={() => openPerson(row.id)}>{row.name}</button>
              <p className="mu">{row.day} {row.time || "Без времени"} · {row.project}</p>
              <span className="tg">{row.waiting ? "Ожидает результата" : "Назначена"}</span>
            </div>
          ))}
          {data.internshipMore ? <p className="mu">Всего ожидают отметки: {data.internships.length + data.internshipMore}. Остальные доступны в карточках кандидатов.</p> : null}
        </section>
      ) : null}
      <div className="tgrid">
        <Section title="Позвонить и связаться" count={data.calls.length} empty="Звонить сегодня некому ✓">
          {show("calls", data.calls).map((person) => (
            <div className="titem" key={person.id}>
              <div className="who"><button className="nm" type="button" onClick={() => openPerson(person.id)}>{person.name}</button><div className="mu">{meta(person)}</div></div>
              <Due person={person} late="Просрочено" today="Сегодня" later="Недозвон" />
              <span className="mu">{person.hint}</span>
              <button className="g s" type="button" onClick={() => api.act(person.id, "snooze")}>Завтра</button>
              <button className="g s" type="button" onClick={() => api.act(person.id, "reached")}>Дозвонился</button>
              {person.forward ? (
                <>
                  <button className="g s" type="button" onClick={() => api.ops(person.id, "contacted")}>Связались</button>
                  <button className="g s" type="button" onClick={() => api.ops(person.id, "waiting-docs")}>Ждём документ</button>
                </>
              ) : null}
            </div>
          ))}
          {!more.calls && data.calls.length > 15 ? <button className="g s" type="button" onClick={() => setMore((prev) => ({ ...prev, calls: true }))}>Показать ещё {data.calls.length - 15}</button> : null}
        </Section>
        <Section title="Выход на смену" count={data.exits.length} empty="Сегодня и завтра выходов нет. Дату можно указать в карточке кандидата («Плановый выход»).">
          {show("exits", data.exits).map((person) => (
            <div className="titem" key={person.id}>
              <div className="who"><button className="nm" type="button" onClick={() => openPerson(person.id)}>{person.name}</button><div className="mu">{meta(person)}</div></div>
              <Due person={person} late="Просрочено" today="Сегодня" later="Завтра" />
              {person.k !== undefined && person.k < 2 ? (
                <>
                  <button className="g s" type="button" onClick={() => api.act(person.id, "hired")}>Вышел</button>
                  <button className="g s" type="button" onClick={() => api.act(person.id, "unanswered")}>Недозвон</button>
                </>
              ) : null}
            </div>
          ))}
        </Section>
        <Section title="Мигранты без трудового договора" count={data.mig.length} empty="У всех работающих мигрантов оформлен договор ✓">
          {show("mig", data.mig).map((person) => (
            <div className="titem" key={person.id}><b>{person.name}</b><div className="mu">{[person.project, person.position].filter(Boolean).join(" · ")}</div><span className="tg r">нет договора</span></div>
          ))}
        </Section>
        <Section title="Не внесён ФОТ" count={data.gaps.length} empty="За последние 4 недели пропусков нет ✓">
          {data.gaps.slice(0, 8).map((gap) => <div className="titem" key={gap.project + gap.label}><b>{gap.project}</b><div className="mu">нет данных за {gap.label}</div></div>)}
          {data.gaps.length ? <button className="g s" type="button" onClick={() => api.tab("fot")}>Открыть «ФОТ»</button> : null}
        </Section>
        <Section title="Без движения 3+ дня" count={data.stale.length} empty="Все кандидаты в движении ✓">
          {data.stale.slice(0, 8).map((person) => (
            <div className="titem" key={person.id}><button className="nm" type="button" onClick={() => openPerson(person.id)}>{person.name}</button><span className="tg">{person.status}</span><span className="mu">{person.days} дн.</span></div>
          ))}
        </Section>
        <div className="card">
          <h2>Воронка сейчас</h2>
          <div className="chips">
            {data.funnel.map((item) => (
              <button key={item.status} className="chipb" type="button" onClick={() => api.tab("cands", item.status)}><b>{item.count}</b>{item.status}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
