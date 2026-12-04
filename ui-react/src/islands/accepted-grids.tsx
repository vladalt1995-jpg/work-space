import { useEffect, useRef, useState } from "react";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

export type AcceptedRow = { id?: string; fio?: string; project?: string; period?: string; advance?: number; phone?: string };
export type AcceptedGrid = { id?: string; project?: string; period?: string; acceptedAt?: string; rows?: AcceptedRow[] };
export type AcceptedSnapshot = { grids: AcceptedGrid[]; month: string };

type Listed = { id?: string; date?: string; project?: string; period?: string; count?: number; total?: number };
type Hit = { gridId?: string; fio?: string; phone?: string; project?: string; period?: string; advance?: number };
type OnecRead = {
  listing: (grids: AcceptedGrid[]) => Listed[];
  totals: (grids: AcceptedGrid[], month: string) => { total: number; count: number };
  search: (grids: AcceptedGrid[], query: string) => Hit[];
};

export function formatMoney(value: number): string {
  return Number(value).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₽";
}

export function monthLabel(ym: string): string {
  const month = Number(ym.slice(5));
  return MONTHS[month - 1] ? `${MONTHS[month - 1]} ${ym.slice(0, 4)}` : ym;
}

export function snapshotAcceptedGrids(): AcceptedSnapshot {
  const read = (globalThis as { workSpaceAcceptedGrids?: () => AcceptedSnapshot }).workSpaceAcceptedGrids;
  if (typeof read !== "function") return { grids: [], month: "" };
  try {
    const data = read();
    return { grids: Array.isArray(data?.grids) ? data.grids : [], month: typeof data?.month === "string" ? data.month : "" };
  } catch {
    return { grids: [], month: "" };
  }
}

function readApi(): OnecRead | null {
  const api = (globalThis as { OnecGrid?: OnecRead & { editAdvance?: unknown; accept?: unknown } }).OnecGrid;
  if (!api || typeof api.listing !== "function" || typeof api.totals !== "function" || typeof api.search !== "function") return null;
  return { listing: api.listing, totals: api.totals, search: api.search };
}

export function AcceptedGrids({ read = snapshotAcceptedGrids }: { read?: () => AcceptedSnapshot }) {
  const [data, setData] = useState<AcceptedSnapshot>({ grids: [], month: "" });
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const readRef = useRef(read);
  readRef.current = read;

  useEffect(() => {
    const tick = () => setData(readRef.current());
    tick();
    const timer = window.setInterval(tick, 1200);
    return () => window.clearInterval(timer);
  }, []);

  const api = readApi();
  if (!api) return <section className="card"><h2>Принятые сетки</h2><p className="mu">Сетки 1С недоступны.</p></section>;
  const listing = api.listing(data.grids);
  const totals = api.totals(data.grids, data.month);
  const hits = query.trim() ? api.search(data.grids, query) : [];
  const open = data.grids.find((grid) => grid.id === openId);
  const monthNote = data.month
    ? (totals.count
      ? `За ${monthLabel(data.month)} по принятым выплатам: ${formatMoney(totals.total)}. Сумма только для чтения.`
      : `За ${monthLabel(data.month)} принятых выплат нет. Месяц остаётся проектным.`)
    : "Показаны все принятые сетки.";

  return (
    <section className="card">
      <h2>Принятые сетки</h2>
      <p className="mu">{monthNote} Принятый аванс здесь не меняется.</p>
      <label>Поиск по ФИО или телефону
        <input type="search" value={query} placeholder="Фамилия или номер" onChange={(event) => setQuery(event.target.value)} />
      </label>
      {query.trim() ? (
        <div>
          {hits.length ? hits.map((hit) => (
            <button key={`${hit.gridId}-${hit.fio}`} className="g s" type="button" onClick={() => setOpenId(hit.gridId || "")}>
              {hit.fio} · {formatMoney(Number(hit.advance))}
            </button>
          )) : <p className="mu">Ничего не найдено</p>}
        </div>
      ) : null}
      {listing.length ? listing.map((item) => (
        <div className="titem" key={item.id}>
          <div className="who">
            <b>{item.project || "Проект не указан"}</b>
            <div className="mu">{item.date} · {item.period} · {item.count} строк</div>
          </div>
          <span>{formatMoney(Number(item.total))}</span>
          <button className="g s" type="button" onClick={() => setOpenId(item.id || "")}>Открыть</button>
        </div>
      )) : <p className="mu">Принятых сеток пока нет.</p>}
      {open ? (
        <div>
          <p className="mu">{open.project} · {open.period} · {String(open.acceptedAt || "").slice(0, 10)}. Только просмотр.</p>
          {(open.rows || []).map((row) => (
            <p key={row.id}>{row.fio} · {row.project} · {formatMoney(Number(row.advance))}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
