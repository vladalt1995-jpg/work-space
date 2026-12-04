import { useEffect, useState } from "react";
import { platform } from "../bridge/platform";

type Checklist = { title: string; loaded: number; total: number; items: { title: string; count: number }[] };

export function DocumentsCard({ person }: { person: string }) {
  const read = (window as Window & { workSpaceDocumentsCard?: (id: string) => Checklist | null }).workSpaceDocumentsCard;
  const list = read?.(person) || null;
  return (
    <section className="contract-doc-card">
      <h2>Документы для трудового договора</h2>
      <p className="mu">{list?.total ? `${list.title} · загружено ${list.loaded} из ${list.total} пунктов` : "Выберите список: патент, ВНЖ или ЕАЭС"}</p>
      {(list?.items || []).map((item) => <p key={item.title}>{item.title} · {item.count}</p>)}
      <button className="b" type="button" data-contract-documents="" onClick={() => (window as Window & { workSpaceDocumentsOpen?: (id: string) => void }).workSpaceDocumentsOpen?.(person)}>Собрать документы</button>
    </section>
  );
}

export function DocumentsSettings() {
  const [path, setPath] = useState("Проверяем папку…");
  useEffect(() => {
    platform<{ path?: string; message?: string }>("documentsStatus")
      .then((state) => setPath(state.path || state.message || "Папка ещё не выбрана"))
      .catch((error: unknown) => setPath(error instanceof Error ? error.message : String(error)));
  }, []);
  return (
    <section className="card settings-card settings-wide">
      <h2>Документы кандидатов</h2>
      <p className="mu">{path}</p>
      <p className="mu">Документы хранятся обычными файлами вне зашифрованной базы.</p>
      <button className="g" type="button" onClick={() => void platform("documentsChooseRoot").then(() => platform<{ path?: string; message?: string }>("documentsStatus")).then((state) => setPath(state.path || state.message || "Папка ещё не выбрана")).catch((error: unknown) => window.alert(error instanceof Error ? error.message : String(error)))}>Выбрать папку документов</button>
    </section>
  );
}
