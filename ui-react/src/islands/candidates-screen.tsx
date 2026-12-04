import { useEffect, useState, type ReactNode } from "react";
import "./candidates.css";

type CandidateRow = {
  id: string;
  date: string;
  name: string;
  phone: string;
  messenger: string;
  messengerContact: string;
  project: string;
  source: string;
  status: string;
  statuses: string[];
  citizen: string;
  contract: string;
  jump: string;
  qugo: string;
  archived: boolean;
  recruiter: string;
  hidden: boolean;
  selected: boolean;
  planExit: string;
  nextContact: string;
};

type Stage = { name: string; count: number; color: string };
type BoardColumn = { name: string; title: string; count: number; more: number; droppable: boolean; cards: CandidateRow[] };

export type CandidatesSnapshot = {
  kpis: { open: number; internships: number; hired: number; total: number };
  query: string;
  project: string;
  projects: string[];
  view: "list" | "board";
  sort: { key: string; dir: number };
  status: string;
  archive: boolean;
  archiveDays: number;
  archiveOptions: { value: number; label: string }[];
  archiveCount: number;
  archiveTitle: string;
  stages: Stage[];
  poolCount: number;
  rows: CandidateRow[];
  shown: number;
  total: number;
  more: number;
  board: BoardColumn[];
  hidden: number[];
  savedViews: { id: string; name: string }[];
  savedViewId: string;
  recruiters: string[];
  recruiter: string;
  selectedCount: number;
  visibleIds: string[];
  messengers: string[];
  sources: string[];
  citizens: string[];
  contracts: string[];
  createStatuses: string[];
  today: string;
  emptyTitle: string;
  emptyText: string;
};

type Payload = Record<string, unknown>;
type Host = Window & {
  workSpaceCandidatesSnapshot?: () => CandidatesSnapshot;
  workSpaceCandidatesAct?: (action: string, payload?: Payload) => void;
};

const empty: CandidatesSnapshot = {
  kpis: { open: 0, internships: 0, hired: 0, total: 0 },
  query: "", project: "", projects: [], view: "list", sort: { key: "date", dir: -1 },
  status: "", archive: false, archiveDays: 60,
  archiveOptions: [], archiveCount: 0, archiveTitle: "", stages: [], poolCount: 0,
  rows: [], shown: 0, total: 0, more: 0, board: [], hidden: [], savedViews: [],
  savedViewId: "", recruiters: [], recruiter: "", selectedCount: 0, visibleIds: [],
  messengers: [], sources: [], citizens: ["РФ", "Мигрант"], contracts: ["Есть", "Нет"],
  createStatuses: [], today: "", emptyTitle: "Пока нет кандидатов",
  emptyText: "Добавьте первого кандидата в форме выше. Статусы, даты звонков и переход в штат появятся сами.",
};

const columns: { index: number; key: keyof CandidateRow | "delete"; label: string; sort?: string }[] = [
  { index: 0, key: "date", label: "Дата", sort: "date" },
  { index: 1, key: "name", label: "Кандидат", sort: "name" },
  { index: 2, key: "project", label: "Проект", sort: "project" },
  { index: 3, key: "source", label: "Откуда", sort: "source" },
  { index: 4, key: "status", label: "Статус", sort: "status" },
  { index: 5, key: "citizen", label: "Гражд." },
  { index: 6, key: "contract", label: "Договор" },
  { index: 7, key: "jump", label: "Jump" },
  { index: 8, key: "qugo", label: "Qugo" },
  { index: 9, key: "delete", label: "Удаление" },
];

function read(): CandidatesSnapshot {
  try { return (window as Host).workSpaceCandidatesSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Payload = {}): void {
  (window as Host).workSpaceCandidatesAct?.(action, payload);
}

function sortMark(data: CandidatesSnapshot, key: string): string {
  if (data.sort.key !== key) return "";
  return data.sort.dir > 0 ? " ▲" : " ▼";
}

function Contacts({ row }: { row: CandidateRow }) {
  return (
    <span className="ds-actions">
      <button className="ds-quiet" type="button" onClick={() => act("call", { id: row.id })}>Позвонить</button>
      <button className="ds-quiet" type="button" onClick={() => act("write", { id: row.id })}>Написать</button>
    </span>
  );
}

function StatusSelect({ row }: { row: CandidateRow }) {
  return (
    <select aria-label={`Статус ${row.name}`} value={row.status} onChange={(event) => act("setStatus", { id: row.id, status: event.target.value })}>
      {row.statuses.map((status) => <option key={status}>{status}</option>)}
    </select>
  );
}

function CreateForm({ data }: { data: CandidatesSnapshot }) {
  return (
    <details className="ds-panel ds-create">
      <summary>Добавить кандидата</summary>
      <h2>Новый кандидат</h2>
      <div className="ds-fields">
        <label>ФИО / метка<input id="cn" placeholder="Иванов И." /></label>
        <label>Телефон<input id="cph" placeholder="+7…" /></label>
        <label>Мессенджер<select id="cmsg"><option value="">Не указан</option>{data.messengers.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>Контакт в мессенджере<input id="cmc" placeholder="@username или номер" /></label>
        <label>ИНН<input id="cinn" placeholder="12 цифр" maxLength={12} inputMode="numeric" /></label>
        <label>СНИЛС<input id="csn" placeholder="XXX-XXX-XXX YY" maxLength={14} /></label>
        <label>Связаться (дата)<input id="cnc" type="date" /></label>
        <label>Плановый выход<input id="cpe" type="date" /></label>
        <label>Дата<input id="cd" type="date" defaultValue={data.today} /></label>
        <label>Склад / проект<input id="cp" list="pj" /></label>
        <label>Откуда<input id="cs" list="sl" /></label>
        <label>Статус<select id="cst">{data.createStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>Гражданство<select id="cc">{data.citizens.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>Трудовой договор<select id="ct">{data.contracts.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>Номер Jump<input id="cjn" placeholder="№ в Jump" onInput={(event) => { if (event.currentTarget.value.trim()) { const box = document.getElementById("cj") as HTMLInputElement | null; if (box) box.checked = true; } }} /></label>
        <label>Номер Qugo<input id="ckn" placeholder="№ в Qugo" onInput={(event) => { if (event.currentTarget.value.trim()) { const box = document.getElementById("ck") as HTMLInputElement | null; if (box) box.checked = true; } }} /></label>
        <label className="ds-check"><input id="cj" type="checkbox" />Jump установлен</label>
        <label className="ds-check"><input id="ck" type="checkbox" />Qugo установлен</label>
        <button id="ca" className="ds-primary" type="button" onClick={() => act("add")}>Добавить</button>
      </div>
      <p className="ds-muted">Нажмите на имя кандидата в списке, чтобы открыть его карточку. Вместо полного ФИО лучше использовать инициалы или внутренний номер.</p>
      <datalist id="pj">{data.projects.map((project) => <option key={project} value={project} />)}</datalist>
      <datalist id="sl">{data.sources.map((source) => <option key={source} value={source} />)}</datalist>
    </details>
  );
}

function Toolbar({ data }: { data: CandidatesSnapshot }) {
  return (
    <div className="ds-tools">
      <label className="ds-grow">Поиск (имя, телефон, номер Jump / Qugo)
        <input id="fq" defaultValue={data.query} onInput={(event) => act("query", { query: event.currentTarget.value })} />
      </label>
      <label>Проект
        <select id="fp" value={data.project} onChange={(event) => act("project", { project: event.target.value })}>
          <option value="">Все</option>
          {data.projects.map((project) => <option key={project}>{project}</option>)}
        </select>
      </label>
      <div className="ds-actions" role="group" aria-label="Вид списка">
        <button type="button" aria-pressed={data.view === "list"} onClick={() => act("view", { view: "list" })}>Список</button>
        <button type="button" aria-pressed={data.view === "board"} onClick={() => act("view", { view: "board" })}>Доска</button>
      </div>
      <button id="ex" type="button" onClick={() => act("export")}>Скачать CSV</button>
      <label>Сохранённый фильтр
        <select aria-label="Сохранённый фильтр" value={data.savedViewId} onChange={(event) => act("applyView", { id: event.target.value })}>
          <option value="">Выбрать…</option>
          {data.savedViews.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => act("saveView")}>Сохранить фильтр</button>
      <button type="button" disabled={!data.savedViewId} onClick={() => act("removeView")}>Удалить фильтр</button>
      <button type="button" onClick={() => act("columns")}>Столбцы</button>
      <button className="ds-primary" type="button" disabled={!data.selectedCount} onClick={() => act("bulk")}>Действие для выбранных ({data.selectedCount})</button>
      {data.recruiters.length ? (
        <label>Рекрутер
          <select data-recruiter-filter="" value={data.recruiter} onChange={(event) => act("recruiter", { recruiter: event.target.value })}>
            <option value="">Все</option>
            {data.recruiters.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      ) : null}
    </div>
  );
}

function Chips({ data }: { data: CandidatesSnapshot }) {
  const archive = (
    <button className="ds-chip" type="button" aria-pressed={data.archive} title={data.archiveTitle} onClick={() => act("archive")}>
      Архив <b>{data.archiveCount}</b>
    </button>
  );
  if (data.view !== "list") return <div className="ds-chips">{archive}</div>;
  return (
    <div className="ds-chips" role="group" aria-label="Статусы">
      <button className="ds-chip" type="button" aria-pressed={!data.status} onClick={() => act("status", { status: "" })}>
        {data.archive ? "Весь архив" : "Все"} <b>{data.poolCount}</b>
      </button>
      {data.stages.map((stage) => (
        <button key={stage.name} className="ds-chip" type="button" aria-pressed={data.status === stage.name} onClick={() => act("status", { status: stage.name })}>
          <i className="ds-dot" style={stage.color ? { background: stage.color } : undefined} aria-hidden="true" />
          {stage.name} <b>{stage.count}</b>
        </button>
      ))}
      {archive}
    </div>
  );
}

function Table({ data }: { data: CandidatesSnapshot }) {
  const visible = columns.filter((column) => column.index === 1 || !data.hidden.includes(column.index));
  const pageIds = data.rows.map((row) => row.id);
  const allChecked = pageIds.length > 0 && pageIds.every((id) => data.rows.find((row) => row.id === id)?.selected);
  return (
    <div className="ds-table-wrap">
      <table>
        <caption className="ds-muted">Кандидаты, показано {data.shown} из {data.total}</caption>
        <thead>
          <tr>
            <th>
              <input type="checkbox" aria-label="Выбрать показанных кандидатов" checked={allChecked} onChange={(event) => act("selectAll", { ids: pageIds, selected: event.target.checked })} />
            </th>
            {visible.map((column) => (
              <th key={column.key} aria-label={column.label}>
                {column.sort ? (
                  <button className="ds-quiet" type="button" onClick={() => act("sort", { key: column.sort })}>{column.label}{sortMark(data, column.sort)}</button>
                ) : column.key === "delete" ? <span className="ds-muted">{column.label}</span> : column.label}
              </th>
            ))}
            <th>Рекрутер</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.id} hidden={row.hidden}>
              <td><input type="checkbox" aria-label={`Выбрать ${row.name}`} checked={row.selected} onChange={(event) => act("select", { id: row.id, selected: event.target.checked })} /></td>
              {visible.map((column) => (
                <td key={column.key} onClick={column.key === "name" ? (event) => {
                  if ((event.target as HTMLElement).closest("button,a,input,select")) return;
                  act("open", { id: row.id });
                } : undefined}>
                  {column.key === "name" ? (
                    <div>
                      <button className="ds-quiet ds-name" type="button" onClick={() => act("open", { id: row.id })}>{row.name}</button>
                      {row.archived ? <span className="ds-chip">архив</span> : null}
                      {row.messenger || row.messengerContact ? <div className="ds-muted">{[row.messenger, row.messengerContact].filter(Boolean).join(" ")}</div> : null}
                      <Contacts row={row} />
                    </div>
                  ) : null}
                  {column.key === "status" ? <StatusSelect row={row} /> : null}
                  {column.key === "delete" ? <button type="button" aria-label={`Удалить ${row.name}`} onClick={() => act("delete", { id: row.id })}>×</button> : null}
                  {column.key !== "name" && column.key !== "status" && column.key !== "delete" ? row[column.key] : null}
                </td>
              ))}
              <td>{row.recruiter}</td>
            </tr>
          ))}
          {data.rows.length ? null : (
            <tr><td colSpan={visible.length + 2}><b>{data.emptyTitle}</b><p className="ds-muted">{data.emptyText}</p></td></tr>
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
  );
}

function Board({ data }: { data: CandidatesSnapshot }) {
  return (
    <div className="ds-board">
      {data.board.map((column) => (
        <section
          key={column.name}
          className="ds-column"
          aria-label={column.title}
          onDragOver={(event) => { if (column.droppable) event.preventDefault(); }}
          onDrop={(event) => {
            if (!column.droppable) return;
            event.preventDefault();
            const id = event.dataTransfer.getData("text/plain");
            if (id) act("setStatus", { id, status: column.name });
          }}
        >
          <header><span>{column.title}</span> <b>{column.count}</b></header>
          {column.cards.length ? column.cards.map((card) => (
            <article key={card.id} className="ds-card" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", card.id)}>
              <button className="ds-quiet ds-name" type="button" onClick={() => act("open", { id: card.id })}>{card.name}</button>
              <p className="ds-muted">{[card.project, card.phone].filter(Boolean).join(" · ")}</p>
              {card.planExit ? <span className="ds-chip">выход {card.planExit}</span> : null}
              {card.nextContact ? <span className="ds-chip">связь {card.nextContact}</span> : null}
              <StatusSelect row={card} />
              <Contacts row={card} />
            </article>
          )) : <p className="ds-muted">пусто</p>}
          {column.more ? <button type="button" onClick={() => act("boardMore", { status: column.name })}>Показать ещё {column.more}</button> : null}
        </section>
      ))}
    </div>
  );
}

function ArchiveNote({ data }: { data: CandidatesSnapshot }): ReactNode {
  if (!data.archive) return null;
  return (
    <p className="ds-muted">
      В архив попадают кандидаты в статусах «Вышел на смену», «Не дошёл» и «Отказ», у которых ничего не менялось дольше{" "}
      <select aria-label="Срок до архива" value={String(data.archiveDays)} onChange={(event) => act("archiveDays", { days: Number(event.target.value) })}>
        {data.archiveOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      . Они учитываются в статистике и находятся поиском. Чтобы вернуть кандидата, смените ему статус.
    </p>
  );
}

export function CandidatesScreen() {
  const [data, setData] = useState<CandidatesSnapshot>(empty);
  useEffect(() => {
    setData(read());
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);
  return (
    <div>
      <div className="ds-kpis">
        <div className="ds-kpi"><span>В работе</span><b>{data.kpis.open}</b><small className="ds-muted">Активные обращения</small></div>
        <div className="ds-kpi"><span>Стажировки</span><b>{data.kpis.internships}</b><small className="ds-muted">Назначенные события</small></div>
        <div className="ds-kpi"><span>Вышли на смену</span><b>{data.kpis.hired}</b><small className="ds-muted">Подтверждённый выход</small></div>
        <div className="ds-kpi"><span>Всего</span><b>{data.kpis.total}</b><small className="ds-muted">С учётом истории</small></div>
      </div>
      <CreateForm data={data} />
      <section className="ds-panel">
        <Toolbar data={data} />
        <Chips data={data} />
      </section>
      <ArchiveNote data={data} />
      {data.view === "board" ? <Board data={data} /> : <Table data={data} />}
    </div>
  );
}
