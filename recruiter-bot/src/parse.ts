export type OpenProject = { id: string; name: string };

export type Draft = {
  name: string;
  phone: string;
  messenger: string;
  messengerContact: string;
  projectId: string;
  citizen: string;
  age: string;
  comment: string;
};

export const phonePattern = /(?:\+7|8|7)[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-()]*\d{2}[\s\-()]*\d{2}/;

export function normalizePhone(raw: string): string {
  return String(raw || "").replace(/[^\d+]/g, "").replace(/^8/, "+7").replace(/^7/, "+7");
}

export function parseRecruiterText(text: string, projects: OpenProject[]): Draft {
  const source = String(text || "").trim();
  const phoneMatch = source.match(phonePattern);
  const phone = phoneMatch ? normalizePhone(phoneMatch[0]) : "";
  const messenger = /whatsapp|ватсап|ватцап/i.test(source) ? "WhatsApp" : /max|макс/i.test(source) ? "Max" : /telegram|телеграм/i.test(source) ? "Telegram" : "";
  const contact = source.match(/@[A-Za-z0-9_]{3,}/)?.[0] || "";
  const citizen = /мигрант/i.test(source) ? "Мигрант" : /рф|росси/i.test(source) ? "РФ" : "";
  const age = source.match(/возраст\s*[:\-]?\s*(\d{2})|(\d{2})\s*лет/i);
  const project = projects.find(item => source.toLowerCase().includes(item.name.toLowerCase()));
  const nameLine = source.split("\n").map(line => line.trim()).find(line => line && !line.includes(phoneMatch?.[0] || "___") && !line.startsWith("@") && !/^\+?\d/.test(line) && !/^(telegram|телеграм|whatsapp|max|рф|мигрант)/i.test(line));
  const named = source.match(/(?:имя|зовут|фио)\s*[:\-]?\s*([A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё\- ]{0,40})/i)?.[1]?.trim();
  const comment = source.split("\n").map(line => line.trim()).filter(line => line && line !== phoneMatch?.[0] && !line.includes(phone) && !line.startsWith("Битрикс:")).join("\n");
  return {
    name: named || nameLine || "",
    phone,
    messenger,
    messengerContact: contact,
    projectId: project?.id || "",
    citizen,
    age: age?.[1] || age?.[2] || "",
    comment
  };
}

export function bitrixLink(text: string): string {
  const match = String(text || "").match(/https:\/\/\S+/i);
  return match && /bitrix/i.test(match[0]) ? match[0].replace(/[),.;]+$/, "") : "";
}
