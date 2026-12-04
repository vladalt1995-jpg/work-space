import { useState } from "react";

export type ChatColumnModel = {
  stage: string;
  project: string;
  task: string;
  services: { key: string; title: string; linked: boolean; stale: boolean }[];
};

const fallbackServices = [
  { key: "telegram", title: "Telegram", linked: false, stale: false },
  { key: "max", title: "MAX", linked: false, stale: false },
  { key: "whatsapp", title: "WhatsApp", linked: false, stale: false },
];
const empty: ChatColumnModel = { stage: "", project: "", task: "", services: fallbackServices };

export function ChatColumn({ person, kind }: { person: string; kind: string }) {
  const read = (window as Window & { workSpaceChatColumn?: (id: string, kind: string) => ChatColumnModel | null }).workSpaceChatColumn;
  const [model] = useState<ChatColumnModel>(() => {
    const loaded = read?.(person, kind);
    return loaded?.services.length ? loaded : { ...(loaded || empty), services: fallbackServices };
  });
  const command = (key: string, name: "open" | "edit" | "remove") => {
    (window as Window & { workSpaceChatCommand?: (id: string, kind: string, key: string, command: string) => void }).workSpaceChatCommand?.(person, kind, key, name);
  };
  return (
    <section className="native-person native-chats">
      <h2>{kind === "staff" ? "Чаты сотрудника" : "Чаты кандидата"}</h2>
      {model.services.map((service) => (
        <div className="native-chat-row" key={service.key}>
          <b>{service.title}</b>
          <p className="mu">{service.stale ? "Связь устарела — привяжите диалог заново" : service.linked ? "Связь подтверждена вами" : "Диалог не привязан"}</p>
          <div className="row">
            {service.linked ? <button className="b s" type="button" onClick={() => command(service.key, "open")}>Открыть чат</button> : null}
            <button className="g s" type="button" data-chat-edit={service.key} onClick={() => command(service.key, "edit")}>{service.linked || service.stale ? "Изменить связь" : "Привязать чат"}</button>
            {service.linked || service.stale ? <button className="g s" type="button" onClick={() => command(service.key, "remove")}>Отвязать</button> : null}
          </div>
        </div>
      ))}
    </section>
  );
}
