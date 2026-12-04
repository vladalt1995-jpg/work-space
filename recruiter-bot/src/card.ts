export function formatDay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
  return match ? `${match[3]}.${match[2]}.${match[1]}` : "";
}

export function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export type CardEvent = {
  id: string;
  name: string;
  project: string;
  status: string;
  messenger?: string;
  citizen?: string;
  age?: string;
  comment?: string;
  reason?: string;
  internshipDate?: string;
  settlementDate?: string;
  hasBitrix?: boolean;
  at?: string;
};

export function statusPhrase(event: CardEvent, askedBitrix: boolean): { text: string; askedBitrix: boolean } {
  let line = "Новый";
  let ask = askedBitrix;
  switch (event.status) {
    case "Взять в работу":
      line = "Новый";
      break;
    case "В работе":
      line = `Взят в работу${event.at ? " · " + formatTime(event.at) : ""}`;
      break;
    case "Недозвон":
      line = "НДЗ";
      break;
    case "Стажировка": {
      const day = formatDay(event.internshipDate || "");
      line = `Стажировка${day ? " · выход " + day : ""}`;
      if (!askedBitrix && !event.hasBitrix) {
        line += "\nПришлите ссылку Bitrix одним сообщением.";
        ask = true;
      } else if (event.hasBitrix) line += "\nСсылка Bitrix сохранена в заметке.";
      break;
    }
    case "Заселение": {
      const day = formatDay(event.settlementDate || "");
      line = `Заселение${day ? " · " + day : ""}`;
      break;
    }
    case "Отказ":
      line = `Отказ${event.reason ? " · " + event.reason : ""}`;
      break;
    case "Вышел на смену":
      line = "Лид закрыт";
      break;
    default:
      return { text: "", askedBitrix };
  }
  return { text: line, askedBitrix: ask };
}

export function cardText(event: CardEvent, askedBitrix: boolean): { text: string; askedBitrix: boolean } {
  const phrase = statusPhrase(event, askedBitrix);
  if (!phrase.text) return phrase;
  const name = event.name || "Без имени";
  const project = event.project ? ` · ${event.project}` : "";
  const details = [
    event.messenger ? `Мессенджер: ${event.messenger}` : "",
    event.citizen ? `Гражданство: ${event.citizen}` : "",
    event.age ? `Возраст: ${event.age}` : "",
    event.comment ? `Комментарий: ${event.comment}` : ""
  ].filter(Boolean);
  return { text: [`${name}${project}`, ...details, phrase.text].filter(Boolean).join("\n"), askedBitrix: phrase.askedBitrix };
}
