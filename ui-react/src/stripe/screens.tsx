import { useEffect, useState, type ReactNode } from "react";
import type { BadgeTone } from "./components/Badge";
import { Badge } from "./components/Badge";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { Metric } from "./components/Metric";
import { Select } from "./components/Select";
import { Table } from "./components/Table";
import { Tabs } from "./components/Tabs";
import { platform } from "../bridge/platform";
import type { FotSnapshot } from "../islands/fot-read";
import type { UpdateState } from "../islands/update-panel";
import { INSTALL_CONFIRM } from "../islands/update-panel";

type TodayPerson = { id: string; name: string; project: string; status: string; hint: string; phone: string; forward?: boolean; k?: number; when?: string; days?: number };
type TodayData = {
  calls: TodayPerson[];
  exits: TodayPerson[];
  stale: TodayPerson[];
  mig: { id: string; name: string; project: string; position: string }[];
  gaps: { project: string; label: string }[];
  kpis: { calls: number; exitsToday: number; exitsLate: number; mig: number; open: number; new14: number };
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
type TodayList = "calls" | "exits" | "gaps" | "stale" | "mig";

const forwardLabel: Record<string, string> = { contacted: "Связались", "waiting-docs": "Ждём документ" };

function money(value: number): string {
  return Number(value).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₽";
}

function dueTone(person: { k?: number }): BadgeTone {
  if (person.k === 0) return "danger";
  if (person.k === 1) return "warning";
  return "neutral";
}

function dueText(person: TodayPerson): string {
  if (person.k === 0) return person.when ? `Просрочено · ${person.when}` : "Просрочено";
  if (person.k === 1) return "Сегодня";
  return person.hint || person.status || "—";
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="ws-actions">{children}</div>;
}

export function StripeToday() {
  const [data, setData] = useState<TodayData | null>(null);
  const [list, setList] = useState<TodayList>("calls");
  const [card, setCard] = useState<CardSnapshot | null>(null);
  const host = window as Window & {
    workSpaceTodaySnapshot?: () => TodayData;
    workSpaceCardSnapshot?: (id: string) => CardSnapshot | null;
    workSpaceTodayAct?: (id: string, action: string) => void;
    workSpaceTodayOps?: (id: string, action: string) => void;
    workSpaceOpenCard?: (id: string) => void;
    workSpaceOpenTab?: (name: string) => void;
    workSpaceReactCard?: string;
  };

  function load(): void {
    setData(host.workSpaceTodaySnapshot?.() || null);
    const kept = host.workSpaceReactCard;
    setCard(kept ? host.workSpaceCardSnapshot?.(kept) || null : null);
  }

  useEffect(() => {
    load();
    window.addEventListener("work-space-screen", load);
    return () => window.removeEventListener("work-space-screen", load);
  }, []);

  function openPerson(id: string): void {
    host.workSpaceReactCard = id;
    setCard(host.workSpaceCardSnapshot?.(id) || null);
  }

  function closeCard(): void {
    host.workSpaceReactCard = "";
    setCard(null);
  }

  if (card) {
    return (
      <div className="ws-page">
        <Card
          title={card.name}
          action={<Button variant="ghost" onClick={closeCard}>К сегодня</Button>}
        >
          <p className="ws-copy">{[card.project, card.status, card.phone].filter(Boolean).join(" · ")}</p>
          {card.recruiter ? <p className="ws-copy">Рекрутер: {card.recruiter}</p> : null}
          {card.hint ? <p className="ws-copy">{card.hint}</p> : null}
          <Actions>
            <Button variant="secondary" onClick={() => host.workSpaceOpenCard?.(card.id)}>Все поля</Button>
            {card.forward.map((action, index) => (
              <Button key={action} variant={index === 0 ? "primary" : "ghost"} onClick={() => host.workSpaceTodayOps?.(card.id, action)}>
                {forwardLabel[action] || action}
              </Button>
            ))}
          </Actions>
          <h2 className="ws-card-title">Назначенные задачи</h2>
          {card.tasks.length ? (
            <Table caption="Задачи" rows={card.tasks} getRowKey={(row) => row.id} columns={[{ key: "title", header: "Задача", render: (row) => row.title }]} />
          ) : <p className="ws-copy">Нет активных задач</p>}
          <h2 className="ws-card-title">Хронология</h2>
          {card.chronology.length ? (
            <Table caption="Хронология" rows={card.chronology} getRowKey={(row) => row.at + row.text} columns={[{ key: "text", header: "Событие", render: (row) => row.text }]} />
          ) : <p className="ws-copy">Новые действия появятся здесь.</p>}
        </Card>
      </div>
    );
  }

  const calls = data?.calls || [];
  const exits = data?.exits || [];
  const gaps = data?.gaps || [];
  const stale = data?.stale || [];
  const mig = data?.mig || [];

  return (
    <div className="ws-page">
      <header className="ws-page-head">
        <div>
          <h1>Сегодня</h1>
          <p>Те же люди и действия, что на классическом экране.</p>
        </div>
      </header>
      <div className="ws-metrics">
        <Metric label="Позвонить" value={String(data?.kpis.calls ?? 0)} />
        <Metric label="Выходят сегодня" value={String(data?.kpis.exitsToday ?? 0)} />
        <Metric label="Просрочен выход" value={String(data?.kpis.exitsLate ?? 0)} />
      </div>
      <Card
        padded={false}
        title="Очередь"
        action={
          <Tabs<TodayList>
            label="Список"
            value={list}
            onChange={setList}
            tabs={[
              { id: "calls", label: "Позвонить" },
              { id: "exits", label: "Выход" },
              { id: "gaps", label: "Нет ФОТ" },
              { id: "stale", label: "Без движения" },
              { id: "mig", label: "Договор" },
            ]}
          />
        }
      >
        {list === "calls" ? (calls.length ? (
          <Table
            caption="Позвонить и связаться"
            rows={calls}
            getRowKey={(row) => row.id}
            columns={[
              { key: "name", header: "Человек", render: (row) => <Button variant="ghost" onClick={() => openPerson(row.id)}>{row.name}</Button> },
              { key: "project", header: "Проект", render: (row) => row.project || "—" },
              { key: "due", header: "Срок", render: (row) => <Badge tone={dueTone(row)}>{dueText(row)}</Badge> },
              {
                key: "actions",
                header: "Действие",
                render: (row) => (
                  <Actions>
                    <Button variant="ghost" onClick={() => host.workSpaceTodayAct?.(row.id, "snooze")}>Завтра</Button>
                    <Button variant="primary" onClick={() => host.workSpaceTodayAct?.(row.id, "reached")}>Дозвонился</Button>
                    {row.forward ? <Button variant="ghost" onClick={() => host.workSpaceTodayOps?.(row.id, "contacted")}>Связались</Button> : null}
                    {row.forward ? <Button variant="ghost" onClick={() => host.workSpaceTodayOps?.(row.id, "waiting-docs")}>Ждём документ</Button> : null}
                  </Actions>
                ),
              },
            ]}
          />
        ) : <p className="ws-copy">Звонить сегодня некому</p>) : null}
        {list === "exits" ? (exits.length ? (
          <Table
            caption="Выход на смену"
            rows={exits}
            getRowKey={(row) => row.id}
            columns={[
              { key: "name", header: "Человек", render: (row) => <Button variant="ghost" onClick={() => openPerson(row.id)}>{row.name}</Button> },
              { key: "project", header: "Проект", render: (row) => row.project || "—" },
              { key: "due", header: "Срок", render: (row) => <Badge tone={dueTone(row)}>{dueText(row)}</Badge> },
              {
                key: "actions",
                header: "Действие",
                render: (row) => row.k !== undefined && row.k < 2 ? (
                  <Actions>
                    <Button variant="ghost" onClick={() => host.workSpaceTodayAct?.(row.id, "unanswered")}>Недозвон</Button>
                    <Button variant="primary" onClick={() => host.workSpaceTodayAct?.(row.id, "hired")}>Вышел</Button>
                  </Actions>
                ) : null,
              },
            ]}
          />
        ) : <p className="ws-copy">Сегодня и завтра выходов нет</p>) : null}
        {list === "gaps" ? (gaps.length ? (
          <>
            <Table
              caption="Не внесён ФОТ"
              rows={gaps}
              getRowKey={(row) => row.project + row.label}
              columns={[
                { key: "project", header: "Проект", render: (row) => row.project },
                { key: "label", header: "Период", render: (row) => <Badge tone="warning">{row.label}</Badge> },
              ]}
            />
            <Actions>
              <Button variant="primary" onClick={() => host.workSpaceOpenTab?.("fot")}>Открыть «ФОТ»</Button>
            </Actions>
          </>
        ) : <p className="ws-copy">За последние 4 недели пропусков нет</p>) : null}
        {list === "stale" ? (stale.length ? (
          <Table
            caption="Без движения"
            rows={stale}
            getRowKey={(row) => row.id}
            columns={[
              { key: "name", header: "Человек", render: (row) => <Button variant="ghost" onClick={() => openPerson(row.id)}>{row.name}</Button> },
              { key: "status", header: "Этап", render: (row) => <Badge tone="neutral">{row.status || "—"}</Badge> },
              { key: "days", header: "Дней", align: "right", render: (row) => String(row.days ?? "") },
            ]}
          />
        ) : <p className="ws-copy">Все кандидаты в движении</p>) : null}
        {list === "mig" ? (mig.length ? (
          <Table
            caption="Мигранты без договора"
            rows={mig}
            getRowKey={(row) => row.id}
            columns={[
              { key: "name", header: "Человек", render: (row) => <Button variant="ghost" onClick={() => openPerson(row.id)}>{row.name}</Button> },
              { key: "project", header: "Проект", render: (row) => [row.project, row.position].filter(Boolean).join(" · ") || "—" },
              { key: "state", header: "Договор", render: () => <Badge tone="danger">нет договора</Badge> },
            ]}
          />
        ) : <p className="ws-copy">У всех работающих мигрантов оформлен договор</p>) : null}
      </Card>
    </div>
  );
}

export function StripeFot() {
  const [data, setData] = useState<FotSnapshot | null>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const load = () => {
      const read = (window as Window & { workSpaceFotSnapshot?: () => FotSnapshot }).workSpaceFotSnapshot;
      setData(read?.() || null);
    };
    load();
    window.addEventListener("work-space-screen", load);
    platform<{ visible?: boolean }>("fotComposition").then((result) => {
      if (typeof result?.visible === "boolean") setOpen(result.visible);
    }).catch(() => undefined);
    return () => window.removeEventListener("work-space-screen", load);
  }, []);
  const snapshot = data;
  const toggle = () => {
    const visible = !open;
    setOpen(visible);
    platform("fotComposition", { visible }).catch(() => undefined);
  };
  const estimate = snapshot?.estimate == null ? "нет" : money(snapshot.estimate);
  return (
    <div className="ws-page">
      <header className="ws-page-head">
        <div>
          <h1>ФОТ</h1>
          <p>Только чтение. Оценка в базу не записывается.</p>
        </div>
      </header>
      <div className="ws-metrics">
        <Metric label="Сумма" value={money(snapshot?.total ?? 0)} hint={`Показано ${snapshot?.count ?? 0} из ${snapshot?.all ?? 0}`} />
        <Metric label="Внесено" value={money(snapshot?.fact ?? 0)} />
        <Metric label="Оценка" value={estimate} hint="В базу не пишется" />
      </div>
      <Card title="Месяц">
        <Select
          label="Месяц"
          name="fot-month"
          value={snapshot?.month || ""}
          options={(snapshot?.choices || [{ value: "", label: "Все месяцы" }]).map((choice) => ({ value: choice.value, label: choice.label }))}
          onChange={(event) => (window as Window & { workSpaceFotMonth?: (ym: string) => void }).workSpaceFotMonth?.(event.target.value)}
        />
        <Actions>
          <Button variant="secondary" onClick={() => (window as Window & { workSpaceFotDownload?: (kind: string) => void }).workSpaceFotDownload?.("csv")}>Скачать CSV</Button>
          <Button variant="secondary" onClick={() => (window as Window & { workSpaceFotDownload?: (kind: string) => void }).workSpaceFotDownload?.("print")}>Страница для печати</Button>
        </Actions>
      </Card>
      <Card title="Состав" action={<Button variant="ghost" aria-expanded={open} onClick={toggle}>{open ? "Скрыть" : "Показать"}</Button>}>
        {open ? (
          <>
            <p className="ws-copy">Суммы — внесённый ФОТ проекта, не личная выплата.</p>
            {snapshot?.rows.length ? (
              <Table
                caption="Состав ФОТ"
                rows={snapshot.rows}
                getRowKey={(row) => row.project + row.from + row.to}
                columns={[
                  { key: "project", header: "Проект", render: (row) => row.project },
                  { key: "dates", header: "Даты", render: (row) => `${row.from} — ${row.to}` },
                  { key: "fact", header: "Сумма", align: "right", render: (row) => money(row.fact) },
                ]}
              />
            ) : <p className="ws-copy">Нет сумм за месяц</p>}
            <h2 className="ws-card-title">Сотрудники</h2>
            {snapshot?.staff.length ? (
              <Table
                caption="Сотрудники"
                rows={snapshot.staff}
                getRowKey={(row) => row.id}
                columns={[
                  { key: "name", header: "Имя", render: (row) => row.name || "Без имени" },
                  { key: "project", header: "Проект", render: (row) => row.project },
                  { key: "status", header: "Статус", render: (row) => <Badge tone="neutral">{row.status}</Badge> },
                ]}
              />
            ) : <p className="ws-copy">В штате по этим проектам никого нет</p>}
            <p className="ws-copy">В подборе: {snapshot?.pipeline ?? 0}. Люди в подборе в рубли не переводятся.</p>
          </>
        ) : <p className="ws-copy">Состав скрыт на этом Mac.</p>}
      </Card>
    </div>
  );
}

export function StripeUpdates() {
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    const refresh = () => { platform<UpdateState>("updateStatus").then(setState).catch(() => undefined); };
    refresh();
    const timer = window.setInterval(refresh, 1200);
    window.addEventListener("work-space-update", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("work-space-update", refresh);
    };
  }, []);
  const busy = !!state?.busy;
  const run = async (action: "updateCheck" | "updateDownload" | "updateInstall" | "updateCancel" | "updateFile") => {
    if (action === "updateInstall" && !window.confirm(INSTALL_CONFIRM)) return;
    try {
      const next = await platform<UpdateState>(action);
      if (next) setState(next);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState((prev) => ({ ...prev, message }));
      window.alert(message);
    }
  };
  const installReady = !!state?.ready;
  return (
    <Card title="Обновления приложения">
      <p className="ws-copy">{state?.current ? `Установлена версия ${state.current}` : "Work Space"}</p>
      <p role="status">{state?.message || "Проверяем состояние…"}</p>
      {busy ? <div className="ws-progress" aria-hidden="true"><span style={{ width: `${state?.percent || 0}%` }} /></div> : null}
      <Actions>
        <Button variant={installReady ? "secondary" : "primary"} data-update="check" disabled={busy} onClick={() => void run("updateCheck")}>Проверить обновления</Button>
        {state?.available ? <Button variant="secondary" disabled={busy} onClick={() => void run("updateDownload")}>Загрузить обновление</Button> : null}
        {installReady ? <Button variant="primary" disabled={busy} onClick={() => void run("updateInstall")}>Установить и перезапустить</Button> : null}
        {busy ? <Button variant="ghost" onClick={() => void run("updateCancel")}>Отменить загрузку</Button> : null}
        <Button variant="secondary" disabled={busy} onClick={() => void run("updateFile")}>Установить из ZIP</Button>
      </Actions>
    </Card>
  );
}

export function StripeDocumentsCard({ person }: { person: string }) {
  const read = (window as Window & { workSpaceDocumentsCard?: (id: string) => { title: string; loaded: number; total: number; items: { title: string; count: number }[] } | null }).workSpaceDocumentsCard;
  const list = read?.(person) || null;
  const items = list?.items || [];
  return (
    <Card title="Документы для трудового договора">
      <p className="ws-copy">{list?.total ? `${list.title} · загружено ${list.loaded} из ${list.total} пунктов` : "Выберите список: патент, ВНЖ или ЕАЭС"}</p>
      {items.length ? (
        <Table
          caption="Пункты документов"
          rows={items}
          getRowKey={(row) => row.title}
          columns={[
            { key: "title", header: "Пункт", render: (row) => row.title },
            { key: "count", header: "Файлы", align: "right", render: (row) => <Badge tone={row.count ? "success" : "neutral"}>{String(row.count)}</Badge> },
          ]}
        />
      ) : <p className="ws-copy">Список ещё не выбран</p>}
      <Actions>
        <Button variant="primary" data-contract-documents="" onClick={() => (window as Window & { workSpaceDocumentsOpen?: (id: string) => void }).workSpaceDocumentsOpen?.(person)}>Собрать документы</Button>
      </Actions>
    </Card>
  );
}

export function StripeDocumentsSettings() {
  const [path, setPath] = useState("Проверяем папку…");
  useEffect(() => {
    platform<{ path?: string; message?: string }>("documentsStatus")
      .then((state) => setPath(state.path || state.message || "Папка ещё не выбрана"))
      .catch((error: unknown) => setPath(error instanceof Error ? error.message : String(error)));
  }, []);
  return (
    <Card title="Документы кандидатов">
      <p className="ws-copy">{path}</p>
      <p className="ws-copy">Документы хранятся обычными файлами вне зашифрованной базы.</p>
      <Actions>
        <Button variant="primary" onClick={() => void platform("documentsChooseRoot").then(() => platform<{ path?: string; message?: string }>("documentsStatus")).then((state) => setPath(state.path || state.message || "Папка ещё не выбрана")).catch((error: unknown) => window.alert(error instanceof Error ? error.message : String(error)))}>Выбрать папку документов</Button>
      </Actions>
    </Card>
  );
}

export function StripeScripts() {
  const [note, setNote] = useState("Режим ещё не включён");
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const read = () => {
      const snapshot = (window as Window & { workSpaceRelaySnapshot?: () => { note: string; enabled: boolean } }).workSpaceRelaySnapshot;
      const state = snapshot?.();
      if (!state) return;
      setNote(state.note);
      setEnabled(state.enabled);
    };
    read();
    window.addEventListener("work-space-screen", read);
    return () => window.removeEventListener("work-space-screen", read);
  }, []);
  return (
    <Card title="Скрипты и файлы на Mac">
      <p className="ws-copy">Текст и фото хранятся локально. Firebase сравнивает версии и временно передаёт недостающее.</p>
      <p className="ws-copy" role="status">{note}</p>
      {enabled ? null : (
        <Actions>
          <Button variant="primary" onClick={() => void (window as Window & { workSpaceRelayEnable?: () => Promise<void> }).workSpaceRelayEnable?.()}>Включить локальное хранение и обмен</Button>
        </Actions>
      )}
    </Card>
  );
}

export function StripeCloud() {
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    const read = (window as Window & { workSpaceCloudSnapshot?: () => { conflict?: boolean } }).workSpaceCloudSnapshot;
    setConflict(!!read?.().conflict);
  }, []);
  const run = (action: string) => (window as Window & { workSpaceCloudAction?: (action: string) => void }).workSpaceCloudAction?.(action);
  const rows = [
    { key: "sync", label: "Синхронизировать", primary: true },
    ...(conflict ? [{ key: "conflicts", label: "Разобрать изменения", primary: false }] : []),
    { key: "diagnose", label: "Проверить доступ", primary: false },
    { key: "login", label: "Войти", primary: false },
    { key: "logout", label: "Выйти", primary: false },
  ];
  return (
    <Card title="Облако" padded={false}>
      <Table
        caption="Действия облака"
        rows={rows}
        getRowKey={(row) => row.key}
        columns={[
          { key: "label", header: "Действие", render: (row) => row.label },
          {
            key: "go",
            header: "",
            align: "right",
            render: (row) => <Button variant={row.primary ? "primary" : "ghost"} onClick={() => run(row.key)}>{row.label}</Button>,
          },
        ]}
      />
    </Card>
  );
}

export function StripeChat({ person, kind }: { person: string; kind: string }) {
  const read = (window as Window & { workSpaceChatColumn?: (id: string, kind: string) => { services: { key: string; title: string; linked: boolean; stale: boolean }[] } | null }).workSpaceChatColumn;
  const model = read?.(person, kind);
  const services = model?.services?.length ? model.services : [
    { key: "telegram", title: "Telegram", linked: false, stale: false },
    { key: "max", title: "MAX", linked: false, stale: false },
    { key: "whatsapp", title: "WhatsApp", linked: false, stale: false },
  ];
  const command = (key: string, name: string) => (window as Window & { workSpaceChatCommand?: (id: string, kind: string, key: string, command: string) => void }).workSpaceChatCommand?.(person, kind, key, name);
  return (
    <Card title={kind === "staff" ? "Чаты сотрудника" : "Чаты кандидата"} padded={false}>
      <Table
        caption="Чаты"
        rows={services}
        getRowKey={(row) => row.key}
        columns={[
          { key: "title", header: "Мессенджер", render: (row) => row.title },
          {
            key: "state",
            header: "Связь",
            render: (row) => <Badge tone={row.stale ? "warning" : row.linked ? "success" : "neutral"}>{row.stale ? "Устарела" : row.linked ? "Привязана" : "Нет связи"}</Badge>,
          },
          {
            key: "actions",
            header: "",
            align: "right",
            render: (row) => (
              <Actions>
                {row.linked ? <Button variant="primary" onClick={() => command(row.key, "open")}>Открыть чат</Button> : null}
                <Button variant="secondary" data-chat-edit={row.key} onClick={() => command(row.key, "edit")}>{row.linked || row.stale ? "Изменить связь" : "Привязать чат"}</Button>
              </Actions>
            ),
          },
        ]}
      />
    </Card>
  );
}
