import { useState } from "react";
import { RiseItem, RiseList } from "../stripe/motion/primitives";
import "./docs-dialog.css";

type DocFile = { id: string; name: string; meta: string; bad: boolean };
type DocItem = { key: string; title: string; hint: string; checked: boolean; canReview: boolean; note: string; files: DocFile[] };
export type DocsSnapshot = {
  name: string;
  project: string;
  category: string;
  busy: boolean;
  storage: string;
  enabled: boolean;
  loaded: number;
  reviewed: number;
  total: number;
  templates: { key: string; title: string }[];
  items: DocItem[];
};

type Host = Window & { workSpaceContractDocsSnapshot?: () => DocsSnapshot };

const empty: DocsSnapshot = {
  name: "", project: "", category: "", busy: false, storage: "", enabled: false,
  loaded: 0, reviewed: 0, total: 0, templates: [], items: [],
};

function read(): DocsSnapshot {
  try { return (window as Host).workSpaceContractDocsSnapshot?.() || empty; }
  catch { return empty; }
}

export function DocsDialog() {
  const [data] = useState(read);
  return (
    <div className="ws-docs">
      <div className="ws-docs-title">
        <div>
          <h2>Документы для трудового договора</h2>
          <p className="ds-muted">{data.name} · {data.project}</p>
        </div>
        <button type="button" data-doc-close="" disabled={data.busy}>Закрыть</button>
      </div>
      <label>Список документов
        <select data-doc-category="" defaultValue={data.category} disabled={data.busy}>
          <option value="">Выберите основание…</option>
          {data.templates.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
        </select>
      </label>
      <div className="ws-docs-note">
        <p className="ds-muted">{data.storage}</p>
        <div className="ws-docs-actions">
          <button type="button" data-doc-root="" disabled={data.busy}>Выбрать папку</button>
          <button type="button" data-doc-folder="" disabled={!data.enabled || data.busy}>Папка кандидата</button>
          <button type="button" data-doc-inspect="" disabled={data.busy}>Проверить файлы</button>
        </div>
      </div>
      {data.category ? (
        <>
          <div className="ws-docs-progress">
            <b>Загружено {data.loaded} из {data.total} · проверено {data.reviewed} из {data.total}</b>
            <progress max={data.total} value={data.reviewed} aria-label="Проверенные пункты" />
            <p className="ds-muted">Для документа с несколькими страницами можно приложить один PDF или несколько фото. Отметьте проверку вручную после просмотра всех сторон и актуальности. Проверка комплекта не меняет статус кандидата или договора.</p>
          </div>
          <RiseList className="ws-docs-list">
            {data.items.map((item) => (
              <RiseItem className="ws-docs-item" key={item.key}>
                <div className="ws-docs-title">
                  <div><b>{item.title}</b><p className="ds-muted">{item.hint}</p></div>
                  <button type="button" data-doc-add={item.key} disabled={!data.enabled || data.busy}>Добавить файлы</button>
                </div>
                <div className="ws-docs-files">
                  {item.files.length ? item.files.map((file) => (
                    <div className="ws-docs-file" key={file.id}>
                      <div><span>{file.name}</span><small className={file.bad ? "is-bad" : ""}>{file.meta}</small></div>
                      <button type="button" data-doc-reveal={file.id} disabled={data.busy}>Показать</button>
                      <button type="button" data-doc-unlink={file.id} data-doc-kind={item.key} disabled={data.busy} aria-label={`Убрать из списка ${file.name}`}>×</button>
                    </div>
                  )) : <p className="ds-muted">Файлы ещё не добавлены</p>}
                </div>
                <label className="ws-docs-check"><input type="checkbox" data-doc-reviewed={item.key} defaultChecked={item.checked} disabled={!item.canReview} />Комплект проверен</label>
                <label>Комментарий{item.key === "receipt" ? " / дата оплаты" : ""}
                  <input data-doc-note={item.key} maxLength={500} defaultValue={item.note} disabled={data.busy} placeholder="Что нужно проверить или дослать" />
                </label>
              </RiseItem>
            ))}
          </RiseList>
        </>
      ) : (
        <div className="ws-docs-empty">
          <b>Выберите список документов</b>
          <p className="ds-muted">Основание задаётся вручную. Гражданство в карточке при этом не меняется.</p>
        </div>
      )}
      <p className="ds-muted">Файлы находятся вне зашифрованной базы. Не забудьте отдельную резервную копию папки документов. При смене списка файлы сохраняются; проверка отмечается отдельно для каждого основания.</p>
    </div>
  );
}
