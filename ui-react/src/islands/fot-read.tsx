import { useEffect, useState } from "react";
import { platform } from "../bridge/platform";

export type FotSnapshot = {
  month: string;
  choices: { value: string; label: string }[];
  count: number;
  total: number;
  all: number;
  rows: { project: string; from: string; to: string; fact: number }[];
  staff: { id: string; name: string; project: string; status: string }[];
  estimate: number | null;
  fact: number;
  covered: number;
  monthDays: number;
  pipeline: number;
};

const empty: FotSnapshot = {
  month: "", choices: [{ value: "", label: "Все месяцы" }], count: 0, total: 0, all: 0,
  rows: [], staff: [], estimate: null, fact: 0, covered: 0, monthDays: 0, pipeline: 0,
};

function money(value: number): string {
  return Number(value).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₽";
}

function readFot(): FotSnapshot {
  const read = (window as Window & { workSpaceFotSnapshot?: () => FotSnapshot }).workSpaceFotSnapshot;
  return read?.() || empty;
}

export function FotRead() {
  const [data, setData] = useState<FotSnapshot>(empty);
  useEffect(() => {
    const load = () => setData(readFot());
    load();
    window.addEventListener("work-space-screen", load);
    return () => window.removeEventListener("work-space-screen", load);
  }, []);
  const [compositionOpen, setCompositionOpen] = useState(true);
  useEffect(() => {
    let live = true;
    platform<{ visible?: boolean }>("fotComposition").then((result) => {
      if (live && typeof result?.visible === "boolean") setCompositionOpen(result.visible);
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const toggleComposition = () => {
    const visible = !compositionOpen;
    setCompositionOpen(visible);
    platform("fotComposition", { visible }).catch(() => undefined);
  };
  const estimate = data.estimate == null ? "недостаточно внесённых дней" : money(data.estimate);
  const covered = data.monthDays > 0 && data.covered >= data.monthDays;
  return (
    <div>
      <section className="card fot-scope">
        <h2>ФОТ</h2>
        <label>Месяц
          <select value={data.month} onChange={(event) => (window as Window & { workSpaceFotMonth?: (ym: string) => void }).workSpaceFotMonth?.(event.target.value)}>
            {data.choices.map((choice) => <option key={choice.value || "all"} value={choice.value}>{choice.label}</option>)}
          </select>
        </label>
        <p>Показано {data.count} из {data.all}. Сумма: {money(data.total)}.</p>
        <p className="mu">{data.month ? (covered ? "Месяц покрыт внесёнными периодами." : "Оценка продлевает уже внесённый ФОТ на оставшиеся дни этого месяца.") : "Открыты все месяцы."} Внесено {money(data.fact)}{data.month ? ` за ${data.covered} из ${data.monthDays} дн. Оценка: ${estimate}.` : "."} Оценка в базу не записывается.</p>
        <div className="row">
          <button className="g" type="button" onClick={() => (window as Window & { workSpaceFotDownload?: (kind: string) => void }).workSpaceFotDownload?.("csv")}>Скачать CSV</button>
          <button className="g" type="button" onClick={() => (window as Window & { workSpaceFotDownload?: (kind: string) => void }).workSpaceFotDownload?.("print")}>Страница для печати</button>
        </div>
      </section>
      <section className="card">
        <div className="row">
          <h2>Состав</h2>
          <button className="g s" type="button" aria-expanded={compositionOpen} onClick={toggleComposition}>{compositionOpen ? "Скрыть" : "Показать"}</button>
        </div>
        {compositionOpen ? (
          <>
            <p className="mu">Суммы — внесённый ФОТ проекта, не личная выплата.</p>
            {data.rows.length ? data.rows.map((row) => (
              <p key={row.project + row.from + row.to}>{row.project} · {row.from} — {row.to} · {money(row.fact)}</p>
            )) : <p className="mu">Нет сумм за месяц</p>}
            <h2>Сотрудники</h2>
            {data.staff.length ? data.staff.map((person) => (
              <p key={person.id}>{person.name || "Без имени"} · {person.project} · {person.status}</p>
            )) : <p className="mu">В штате по этим проектам никого нет</p>}
            <p className="mu">В подборе: {data.pipeline}. Люди в подборе в рубли не переводятся.</p>
          </>
        ) : null}
      </section>
    </div>
  );
}
