import { useEffect, useState } from "react";
import { RiseItem, RiseList } from "../stripe/motion/primitives";
import "./scripts.css";

export type ScriptPhoto = { id: string; src: string };
export type ScriptCard = {
  id: string;
  title: string;
  project: string;
  stage: string;
  stageColor: string;
  text: string;
  pinned: boolean;
  photoCount: number;
  extra: number;
  photos: ScriptPhoto[];
};
export type ScriptsSnapshot = {
  q: string;
  project: string;
  stage: string;
  stages: string[];
  canShare: boolean;
  chips: { value: string; label: string; count: number }[];
  scripts: ScriptCard[];
  emptyKind: "" | "none" | "filter";
  library: {
    count: number;
    size: string;
    warning: string;
    unused: boolean;
    items: { id: string; name: string; src: string; use: string }[];
  };
};

type Payload = Record<string, unknown>;
type Host = Window & {
  workSpaceScriptsSnapshot?: () => ScriptsSnapshot;
  workSpaceScriptsAct?: (action: string, payload?: Payload) => void;
};

const empty: ScriptsSnapshot = {
  q: "", project: "*", stage: "", stages: [], canShare: false, chips: [], scripts: [], emptyKind: "none",
  library: { count: 0, size: "0,0 МБ", warning: "", unused: false, items: [] },
};

function read(): ScriptsSnapshot {
  try { return (window as Host).workSpaceScriptsSnapshot?.() || empty; }
  catch { return empty; }
}

function act(action: string, payload: Payload = {}): void {
  void (window as Host).workSpaceScriptsAct?.(action, payload);
}

function Card({ script, canShare }: { script: ScriptCard; canShare: boolean }) {
  return (
    <RiseItem className="ws-script-card">
      <div className="ws-script-head">
        <b>{script.title}</b>
        <button className={script.pinned ? "is-on" : ""} type="button" title="Закрепить сверху" onClick={() => act("pin", { id: script.id })}>{script.pinned ? "★" : "☆"}</button>
      </div>
      <div className="ws-script-tags">
        <span>{script.project || "Все склады"}</span>
        {script.stage ? <span style={script.stageColor ? { color: script.stageColor } : undefined}>{script.stage}</span> : null}
      </div>
      <p className="ws-script-text">{script.text || "Текст не заполнен"}</p>
      {script.photos.length ? (
        <div className="ws-script-photos">
          {script.photos.map((photo) => (
            <button key={photo.id} className="pth" type="button" data-ph={photo.id} onClick={() => act("photo", { id: photo.id })}>
              {photo.src ? <img src={photo.src} alt="" /> : null}
            </button>
          ))}
          {script.extra ? <span>+{script.extra}</span> : null}
        </div>
      ) : null}
      <div className="ws-script-actions">
        <button className="ds-primary" type="button" onClick={() => act("copyText", { id: script.id })}>Копировать текст</button>
        {script.photoCount ? (
          <>
            <button type="button" title={script.photoCount > 1 ? "Chrome кладёт в буфер одну картинку, поэтому все фото склеиваются в одну" : "Скопировать фото"} onClick={() => act("copyPhotos", { id: script.id })}>Копировать фото ({script.photoCount})</button>
            <button type="button" title="Скачать каждое фото отдельным файлом" onClick={() => act("download", { id: script.id })}>Скачать фото</button>
            {canShare ? <button type="button" title="Меню «Поделиться» macOS: мессенджеры получат все фото сразу" onClick={() => act("share", { id: script.id })}>Поделиться…</button> : null}
          </>
        ) : null}
        <button type="button" onClick={() => act("edit", { id: script.id })}>Изменить</button>
      </div>
    </RiseItem>
  );
}

export function ScriptsScreen() {
  const [data, setData] = useState<ScriptsSnapshot>(empty);
  useEffect(() => {
    setData(read());
    const onScreen = () => setData(read());
    window.addEventListener("work-space-screen", onScreen);
    return () => window.removeEventListener("work-space-screen", onScreen);
  }, []);
  const library = data.library;
  return (
    <div className="ws-scripts">
      <section className="ds-panel">
        <div className="ds-tools">
          <label className="ds-grow">Поиск
            <input id="scq" type="search" placeholder="Название или текст скрипта" defaultValue={data.q} onInput={(event) => act("query", { q: event.currentTarget.value })} />
          </label>
          <label>Подходит для этапа
            <select id="scs" value={data.stage} onChange={(event) => act("stage", { stage: event.target.value })}>
              <option value="">Любой этап</option>
              {data.stages.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
            </select>
          </label>
          <button className="ds-primary" type="button" onClick={() => act("new")}>Новый скрипт</button>
        </div>
        <div className="ds-chips" role="group" aria-label="Склад скрипта">
          {data.chips.map((chip) => (
            <button key={chip.value || "common"} className="ds-chip" type="button" aria-pressed={data.project === chip.value} onClick={() => act("project", { project: chip.value })}>
              {chip.label} <b>{chip.count}</b>
            </button>
          ))}
        </div>
      </section>
      {data.emptyKind === "none" ? (
        <section className="ds-panel">
          <b>Скриптов пока нет</b>
          <p className="ds-muted">Создайте шаблон сообщения для кандидата: приглашение, документы, условия проживания и тарифы, и прикрепите фото. Дальше одной кнопкой копируете текст и фото и вставляете в чат.</p>
          <div className="ds-actions">
            <button className="ds-primary" type="button" onClick={() => act("new")}>Создать скрипт</button>
            <button type="button" onClick={() => act("seed")}>Добавить примеры</button>
          </div>
        </section>
      ) : null}
      {data.emptyKind === "filter" ? (
        <section className="ds-panel">
          <b>Ничего не найдено</b>
          <p className="ds-muted">Измените поиск, склад или этап.</p>
        </section>
      ) : null}
      {data.scripts.length ? (
        <RiseList className="ws-scripts-grid">
          {data.scripts.map((script) => <Card key={script.id} script={script} canShare={data.canShare} />)}
        </RiseList>
      ) : null}
      <section className="ds-panel">
        <h2>Фото в библиотеке <span>{library.count}</span></h2>
        <p className="ds-muted">Занимают {library.size} в файле данных. Одно фото можно прикреплять к нескольким скриптам. {library.warning}</p>
        {library.items.length ? (
          <div className="ws-script-library">
            {library.items.map((item) => (
              <div className="pth" key={item.id}>
                <button type="button" data-ph={item.id} onClick={() => act("photo", { id: item.id })}>
                  {item.src ? <img src={item.src} alt="" /> : null}
                </button>
                <span title={item.name}>{item.name}</span>
                <small>{item.use}</small>
                <button type="button" aria-label={`Удалить фото ${item.name}`} onClick={() => act("deleteMedia", { id: item.id })}>×</button>
              </div>
            ))}
          </div>
        ) : <p className="ds-muted">Фото пока нет. Добавьте их здесь или прямо в скрипте.</p>}
        <div className="ds-actions">
          <button type="button" data-addph="" data-file-add="true">Добавить файлы</button>
          {library.unused ? <button type="button" onClick={() => act("clean")}>Удалить неиспользуемые</button> : null}
        </div>
      </section>
    </div>
  );
}
