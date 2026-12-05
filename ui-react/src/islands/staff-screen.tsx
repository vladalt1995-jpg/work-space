import { useEffect, useState } from "react";
import { Swap } from "../stripe/motion/primitives";
import "./staff.css";

export type StaffRow = {
  id: string;
  name: string;
  project: string;
  position: string;
  start: string;
  citizen: string;
  contract: string;
  status: string;
};

export type StaffProject = {
  project: string;
  working: number;
  rf: number;
  migrants: number;
  withContract: number;
  withoutContract: number;
  rate: string;
  bar: number;
};

export type StaffSnapshot = {
  q: string;
  project: string;
  status: string;
  sort: { key: string; dir: number };
  projects: string[];
  statuses: string[];
  citizens: string[];
  contracts: string[];
  today: string;
  kpis: {
    working: number;
    rf: number;
    migrants: number;
    migrantsContract: number;
    migrantsOpen: number;
    contractRate: string;
    fired: number;
  };
  missing: { id: string; name: string }[];
  breakdown: StaffProject[];
  filters: { key: string; label: string; count: number }[];
  rows: StaffRow[];
  shown: number;
  total: number;
  more: number;
  emptyTitle: string;
  emptyText: string;
};

type Payload = Record<string, unknown>;
type Host = Window & {
  workSpaceStaffSnapshot?: () => StaffSnapshot;
  workSpaceStaffAct?: (action: string, payload?: Payload) => void;
};

const empty: StaffSnapshot = {
  q: "", project: "", status: "Работает", sort: { key: "project", dir: 1 },
  projects: [], statuses: ["Работает", "Уволен"], citizens: ["РФ", "Мигрант"],
  contracts: ["Не указано", "Есть", "Нет"], today: "",
  kpis: { working: 0, rf: 0, migrants: 0, migrantsContract: 0, migrantsOpen: 0, contractRate: "—", fired: 0 },
  missing: [], breakdown: [], filters: [], rows: [], shown: 0, total: 0, more: 0,
  emptyTitle: "Штат пока пуст",
  emptyText: "Сотрудники появляются сами, когда кандидат получает статус «Вышел на смену». Можно и добавить вручную в форме выше.",
};

function read(): StaffSnapshot {
  try { return (window as Host).workSpaceStaffSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Payload = {}): void {
  (window as Host).workSpaceStaffAct?.(action, payload);
}

function mark(data: StaffSnapshot, key: string): string {
  if (data.sort.key !== key) return "";
  return data.sort.dir > 0 ? " ▲" : " ▼";
}

const columns: { key: string; label: string }[] = [
  { key: "name", label: "Сотрудник" },
  { key: "project", label: "Проект" },
  { key: "position", label: "Должность" },
  { key: "start", label: "Выход" },
];

export function StaffScreen() {
  const [data, setData] = useState<StaffSnapshot>(empty);
  useEffect(() => {
    setData(read());
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);
  const kpis = data.kpis;
  return (
    <div className="ws-staff">
      <div className="ds-kpis">
        <div className="ds-kpi"><span>Работает сейчас</span><b>{kpis.working}</b></div>
        <div className="ds-kpi"><span>Граждане РФ</span><b>{kpis.rf}</b></div>
        <div className="ds-kpi"><span>Мигранты</span><b>{kpis.migrants}</b></div>
        <div className="ds-kpi"><span>Мигранты с договором</span><b>{kpis.migrantsContract}</b></div>
        <div className="ds-kpi"><span>Мигранты без договора</span><b className={kpis.migrantsOpen ? "ws-staff-bad" : ""}>{kpis.migrantsOpen}</b></div>
        <div className="ds-kpi"><span>С договором (весь штат)</span><b>{kpis.contractRate}</b></div>
        <div className="ds-kpi"><span>Уволено</span><b>{kpis.fired}</b></div>
      </div>
      {data.missing.length ? (
        <section className="ds-panel">
          <h2>Мигранты без трудового договора</h2>
          <div className="ds-chips">
            {data.missing.map((person) => (
              <button key={person.id} className="ds-chip" type="button" onClick={() => act("open", { id: person.id })}>{person.name}</button>
            ))}
          </div>
        </section>
      ) : null}
      <section className="ds-panel">
        <div className="ds-tools">
          <label className="ds-grow">Поиск
            <input id="sq" type="search" placeholder="Имя, должность, проект" defaultValue={data.q} onInput={(event) => act("query", { q: event.currentTarget.value })} />
          </label>
          <label>Проект
            <select value={data.project} onChange={(event) => act("project", { project: event.target.value })}>
              <option value="">Все проекты</option>
              {data.projects.map((project) => <option key={project}>{project}</option>)}
            </select>
          </label>
          <button id="sx" type="button" onClick={() => act("export")}>Скачать CSV</button>
        </div>
        <div className="ds-chips" role="group" aria-label="Статус штата">
          {data.filters.map((filter) => (
            <button key={filter.key} className="ds-chip" type="button" aria-pressed={data.status === filter.key} onClick={() => act("status", { status: filter.key })}>
              {filter.label} <b>{filter.count}</b>
            </button>
          ))}
        </div>
      </section>
      <Swap viewKey={`${data.status}:${data.project}:${data.sort.key}:${data.sort.dir}`}>
        <div className="ds-table-wrap">
          <table>
            <caption className="ds-muted">Показано {data.shown} из {data.total}</caption>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.key}>
                    <button className="ds-quiet" type="button" onClick={() => act("sort", { key: column.key })}>{column.label}{mark(data, column.key)}</button>
                  </th>
                ))}
                <th>Гражд.</th>
                <th>Договор</th>
                <th>
                  <button className="ds-quiet" type="button" onClick={() => act("sort", { key: "status" })}>Статус{mark(data, "status")}</button>
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  <td><button className="ds-quiet ds-name" type="button" onClick={() => act("open", { id: row.id })}>{row.name}</button></td>
                  <td>{row.project}</td>
                  <td>{row.position}</td>
                  <td>{row.start}</td>
                  <td>
                    <select aria-label={`Гражданство ${row.name}`} value={row.citizen} onChange={(event) => act("field", { id: row.id, field: "citizen", value: event.target.value })}>
                      {data.citizens.map((citizen) => <option key={citizen}>{citizen}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Договор ${row.name}`} value={row.contract} onChange={(event) => act("field", { id: row.id, field: "contract", value: event.target.value })}>
                      {data.contracts.map((contract) => <option key={contract}>{contract}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Статус ${row.name}`} value={row.status} onChange={(event) => act("field", { id: row.id, field: "status", value: event.target.value })}>
                      {data.statuses.map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </td>
                  <td><button type="button" aria-label={`Удалить ${row.name}`} onClick={() => act("delete", { id: row.id })}>×</button></td>
                </tr>
              ))}
              {data.rows.length ? null : (
                <tr><td colSpan={8}><b>{data.emptyTitle}</b><p className="ds-muted">{data.emptyText}</p></td></tr>
              )}
            </tbody>
          </table>
          {data.more ? (
            <div className="ds-actions">
              <span className="ds-muted">Показано {data.shown} из {data.total}</span>
              <button type="button" onClick={() => act("more")}>Показать ещё {data.more}</button>
              <button type="button" onClick={() => act("moreAll")}>Показать все</button>
            </div>
          ) : null}
        </div>
      </Swap>
      <form className="ds-panel ws-staff-form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value || "";
        act("add", { name: value("name"), project: value("project"), position: value("position"), start: value("start"), citizen: value("citizen"), contract: value("contract") });
      }}>
        <h2>Добавить сотрудника</h2>
        <div className="ds-fields">
          <label>ФИО / метка<input id="sn" name="name" placeholder="Иванов И." /></label>
          <label>Склад / проект<input id="sp" name="project" list="pj" /></label>
          <label>Должность<input id="spo" name="position" placeholder="Комплектовщик" /></label>
          <label>Дата выхода<input id="sd" name="start" type="date" defaultValue={data.today} /></label>
          <label>Гражданство<select id="sc" name="citizen">{data.citizens.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Трудовой договор<select id="sk" name="contract">{data.contracts.filter((item) => item !== "Не указано").map((item) => <option key={item}>{item}</option>)}</select></label>
          <button id="sa" className="ds-primary" type="submit">Добавить</button>
        </div>
        <datalist id="pj">{data.projects.map((project) => <option key={project} value={project} />)}</datalist>
      </form>
      {data.breakdown.length ? (
        <div className="ds-table-wrap">
          <table>
            <caption className="ds-muted">Штат по проектам</caption>
            <thead>
              <tr>
                <th>Проект</th><th>Работает</th><th>РФ</th><th>Мигранты</th><th>С договором</th><th>Без договора</th><th>Оформлено</th><th />
              </tr>
            </thead>
            <tbody>
              {data.breakdown.map((row) => (
                <tr key={row.project}>
                  <td>{row.project}</td>
                  <td>{row.working}</td>
                  <td>{row.rf}</td>
                  <td>{row.migrants}</td>
                  <td>{row.withContract}</td>
                  <td className={row.withoutContract ? "ws-staff-bad" : ""}>{row.withoutContract}</td>
                  <td>{row.rate}</td>
                  <td><div className="ws-staff-bar" aria-hidden="true"><i style={{ width: `${row.bar}%` }} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
