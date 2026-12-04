import { Fragment, useEffect, useState } from "react";
import { Swap } from "../stripe/motion/primitives";
import "./sheets.css";

export type SheetRow = {
  id: string;
  name: string;
  project: string;
  projectLabel: string;
  url: string;
  opened: string;
};

export type SheetsSnapshot = {
  q: string;
  total: number;
  shown: number;
  projects: string[];
  recent: SheetRow[];
  rows: SheetRow[];
  selected: SheetRow | null;
  emptyTitle: string;
  emptyText: string;
};

type Payload = Record<string, unknown>;
type Host = Window & {
  workSpaceSheetsSnapshot?: () => SheetsSnapshot;
  workSpaceSheetsAct?: (action: string, payload?: Payload) => void;
};

const empty: SheetsSnapshot = {
  q: "", total: 0, shown: 0, projects: [], recent: [], rows: [], selected: null,
  emptyTitle: "Пока нет таблиц",
  emptyText: "Добавьте ссылку на первую Google Таблицу выше. Она откроется в одной и той же вкладке, и Chrome не будет копить десятки тяжёлых страниц.",
};

const hint = "Кнопка «Открыть» всегда использует одну и ту же вкладку — так в Chrome не копятся десятки тяжёлых таблиц и батарея живёт дольше.";

function read(): SheetsSnapshot {
  try { return (window as Host).workSpaceSheetsSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Payload = {}): void {
  (window as Host).workSpaceSheetsAct?.(action, payload);
}

function OpenLinks({ row }: { row: SheetRow }) {
  return (
    <>
      <a className="ws-sheets-open" data-sid={row.id} href={row.url} target="hr_sheet" rel="noopener">Открыть</a>
      <a data-sid={row.id} href={row.url} target="_blank" rel="noopener">В новой вкладке</a>
    </>
  );
}

function Editor({ row }: { row: SheetRow }) {
  return (
    <form className="ds-panel" key={row.id} onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value || "";
      act("save", { id: row.id, name: value("name"), project: value("project"), url: value("url") });
    }}>
      <h2>Таблица</h2>
      <div className="ds-fields">
        <label>Название<input name="name" defaultValue={row.name} /></label>
        <label>Проект / склад<input name="project" defaultValue={row.project} list="pj" /></label>
        <label className="ds-grow">Ссылка на Google Таблицу<input name="url" defaultValue={row.url} /></label>
      </div>
      <div className="ds-actions">
        <button className="ds-primary" type="submit">Сохранить</button>
        <OpenLinks row={row} />
        <button type="button" onClick={() => act("delete", { id: row.id })}>Удалить</button>
      </div>
      {row.opened ? <p className="ds-muted">Открывали {row.opened}</p> : null}
    </form>
  );
}

export function SheetsScreen() {
  const [data, setData] = useState<SheetsSnapshot>(empty);
  useEffect(() => {
    setData(read());
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);
  return (
    <div className="ws-sheets">
      <form className="ds-panel" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value || "";
        act("add", { name: value("name"), project: value("project"), url: value("url") });
      }}>
        <h2>Добавить таблицу</h2>
        <div className="ds-fields">
          <label>Название<input id="sn" name="name" placeholder="Склад №1 — подбор" /></label>
          <label>Проект / склад<input id="sp" name="project" list="pj" placeholder="Склад №1" /></label>
          <label className="ds-grow">Ссылка на Google Таблицу<input id="su" name="url" placeholder="https://docs.google.com/spreadsheets/d/…" /></label>
          <button id="sa" className="ds-primary" type="submit">Добавить</button>
        </div>
        <p className="ds-muted">{hint}</p>
        <datalist id="pj">{data.projects.map((project) => <option key={project} value={project} />)}</datalist>
      </form>
      <section className="ds-panel">
        <div className="ds-tools">
          <label className="ds-grow">Поиск
            <input id="sq" type="search" placeholder="Название или склад" defaultValue={data.q} onInput={(event) => act("query", { q: event.currentTarget.value })} />
          </label>
          <span className="ds-muted">Показано {data.shown} из {data.total}</span>
        </div>
        {data.recent.length ? (
          <div className="ds-chips" aria-label="Недавно открытые">
            <span className="ds-muted">Недавно открытые</span>
            {data.recent.map((row) => (
              <button key={row.id} className="ds-chip" type="button" aria-pressed={data.selected?.id === row.id} onClick={() => act("select", { id: row.id })}>{row.name}</button>
            ))}
          </div>
        ) : null}
      </section>
      <div className="ws-sheets-main">
        {data.rows.length ? (
          <div className="ds-table-wrap">
            <table>
              <caption className="ds-muted">Таблицы по складам</caption>
              <thead>
                <tr><th>Название</th><th>Открывали</th><th>Действия</th></tr>
              </thead>
              <tbody>
                {data.rows.map((row, index) => {
                  const header = index === 0 || data.rows[index - 1].projectLabel !== row.projectLabel;
                  return (
                    <Fragment key={row.id}>
                      {header ? <tr className="ws-sheets-group"><td colSpan={3}>{row.projectLabel}</td></tr> : null}
                      <tr className={data.selected?.id === row.id ? "is-on" : ""}>
                        <td><button className="ds-quiet ds-name" type="button" onClick={() => act("select", { id: row.id })}>{row.name}</button></td>
                        <td>{row.opened || "—"}</td>
                        <td className="ds-actions">
                          <OpenLinks row={row} />
                          <button type="button" aria-label={`Удалить ${row.name}`} onClick={() => act("delete", { id: row.id })}>×</button>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <section className="ds-panel">
            <b>{data.emptyTitle}</b>
            <p className="ds-muted">{data.emptyText}</p>
          </section>
        )}
        <Swap viewKey={data.selected?.id || "none"}>
          {data.selected ? <Editor row={data.selected} /> : (
            <section className="ds-panel">
              <h2>Просмотр</h2>
              <p className="ds-muted">Выберите таблицу в списке, чтобы поправить название, склад или ссылку. Сама таблица открывается в Google.</p>
            </section>
          )}
        </Swap>
      </div>
    </div>
  );
}
