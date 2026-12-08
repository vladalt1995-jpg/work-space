import { useEffect, useRef, useState } from "react";
import { Badge, type BadgeTone } from "../stripe/components/Badge";
import { Button } from "../stripe/components/Button";
import { RiseItem, RiseList, Swap } from "../stripe/motion/primitives";
import "./tasks.css";

export type TaskRow = {
  id: string;
  title: string;
  done: boolean;
  checkDisabled: boolean;
  canDelay: boolean;
  deleteLabel: string;
  personKind: "" | "candidate" | "staff";
  personId: string;
  personName: string;
  project: string;
  whenLabel: string;
  completed: string;
  dueChip: string;
  dueTone: BadgeTone;
  stateChip: string;
  stateTone: BadgeTone;
};

export type TasksSnapshot = {
  q: string;
  project: string;
  filter: string;
  page: number;
  pages: number;
  total: number;
  from: number;
  to: number;
  reset: boolean;
  projects: string[];
  filters: { key: string; label: string; count: number }[];
  rows: TaskRow[];
};

type Payload = Record<string, unknown>;
type Host = Window & {
  workSpaceTasksSnapshot?: () => TasksSnapshot;
  workSpaceTasksAct?: (action: string, payload?: Payload) => void;
};

const empty: TasksSnapshot = {
  q: "", project: "", filter: "active", page: 0, pages: 1, total: 0, from: 0, to: 0,
  reset: false, projects: [], filters: [], rows: [],
};

function read(): TasksSnapshot {
  try { return (window as Host).workSpaceTasksSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Payload = {}): void {
  (window as Host).workSpaceTasksAct?.(action, payload);
}

function Person({ row }: { row: TaskRow }) {
  if (row.personId && row.personKind === "candidate") {
    return <Button className="ws-task-name" variant="ghost" data-native-cand={row.personId}>{row.personName}</Button>;
  }
  if (row.personId && row.personKind === "staff") {
    return <Button className="ws-task-name" variant="ghost" data-native-staff={row.personId}>{row.personName}</Button>;
  }
  return <span>{row.personName}</span>;
}

function TaskLine({ row }: { row: TaskRow }) {
  return (
    <RiseItem className={row.done ? "ws-task-row ws-task-done" : "ws-task-row"}>
      <input
        type="checkbox"
        data-taskdone={row.id}
        defaultChecked={row.done}
        disabled={row.checkDisabled}
        aria-label={`Выполнено: ${row.title}`}
      />
      <div className="ws-task-who">
        <Button className="ws-task-name" variant="ghost" data-edit-task={row.id}>{row.title}</Button>
        <div className="ws-task-meta">{row.whenLabel}{row.completed}</div>
      </div>
      <div className="ws-task-person"><Person row={row} /></div>
      <div className="ws-task-project">{row.project}</div>
      <div className="ws-task-chips">
        {row.dueChip ? <Badge tone={row.dueTone}>{row.dueChip}</Badge> : null}
        {row.stateChip ? <Badge tone={row.stateTone}>{row.stateChip}</Badge> : null}
      </div>
      <div className="ws-task-actions">
        {row.canDelay ? <Button data-taskdelay={row.id}>Завтра</Button> : null}
        <Button
          variant={row.deleteLabel === "×" ? "ghost" : "secondary"}
          data-taskdelete={row.id}
          aria-label={row.deleteLabel === "×" ? `Удалить задачу: ${row.title}` : undefined}
        >{row.deleteLabel}</Button>
      </div>
    </RiseItem>
  );
}

export function TasksScreen() {
  const [data, setData] = useState<TasksSnapshot>(read);
  const search = useRef<HTMLInputElement>(null);
  const board = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);

  const note = data.total
    ? `Показаны ${data.from}–${data.to} из ${data.total}`
    : "Задач по выбранным условиям нет";

  return (
    <div className="ws-tasks">
      <section className="ws-task-panel">
        <div className="ws-task-toolbar">
          <label className="ws-field">
            <span className="ws-label">Поиск задач</span>
            <input
              ref={search}
              id="task-search"
              className="ws-input"
              type="search"
              placeholder="Задача, кандидат или проект"
              value={data.q}
              onChange={(event) => act("query", { q: event.target.value })}
            />
          </label>
          <label className="ws-field">
            <span className="ws-label">Проект</span>
            <select
              id="task-project"
              className="ws-select"
              value={data.project}
              onChange={(event) => act("project", { project: event.target.value })}
            >
              <option value="">Все проекты</option>
              {data.projects.map((project) => <option key={project} value={project}>{project}</option>)}
            </select>
          </label>
          <div className="ws-task-tools">
            {data.reset ? <Button onClick={() => { act("reset"); search.current?.focus(); }}>Сбросить</Button> : null}
            <Button variant="primary" data-new-task="">Добавить задачу</Button>
          </div>
        </div>
        <div className="ws-task-filters" role="group" aria-label="Сроки и состояние задач">
          {data.filters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className="ws-task-chip"
              aria-pressed={data.filter === filter.key}
              onClick={() => act("filter", { filter: filter.key })}
            >
              {filter.label} <span className="ws-task-count">{filter.count}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="ws-task-panel" ref={board}>
        <p className="ws-task-note" role="status">{note}</p>
        <div className="ws-task-head" aria-hidden="true">
          <span />
          <span>Задача</span>
          <span>Человек</span>
          <span>Проект</span>
          <span>Срок</span>
          <span />
        </div>
        <Swap viewKey={`${data.filter}:${data.page}`}>
          {data.rows.length ? (
            <RiseList className="ws-task-list">
              {/* The checkbox is uncontrolled for the document listeners; a changed state gets a new row. */}
              {data.rows.map((row) => <TaskLine key={row.done ? row.id + ":done" : row.id} row={row} />)}
            </RiseList>
          ) : (
            <div className="ws-task-empty">
              <b>Здесь пока пусто</b>
              <p>Выберите другой фильтр, измените поиск или добавьте задачу.</p>
            </div>
          )}
        </Swap>
        {data.pages > 1 ? (
          <div className="ws-task-pages">
            <Button disabled={data.page === 0} onClick={() => { act("page", { page: data.page - 1 }); board.current?.scrollIntoView({ block: "start" }); }}>Назад</Button>
            <span>Страница {data.page + 1} из {data.pages}</span>
            <Button disabled={data.page >= data.pages - 1} onClick={() => { act("page", { page: data.page + 1 }); board.current?.scrollIntoView({ block: "start" }); }}>Далее</Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
