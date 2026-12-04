export const GREETING = `Привет! Я бот Work Space.

Отправь данные кандидата — он сразу появится в системе.

Формат:
ФИО
Телефон
Мессенджер
Проект (выбери из списка)
Гражданство
Возраст
Комментарий

После отправки ты увидишь карточку. Статус будет обновляться автоматически.`;

export function isStart(text: string): boolean {
  return /^\/start(?:@\w+)?(?:\s|$)/i.test(String(text || "").trim());
}

export function isName(text: string): boolean {
  return /^\/name(?:@\w+)?(?:\s|$)/i.test(String(text || "").trim());
}

export function missingLabels(draft: { name: string; phone: string }): string[] {
  const missing: string[] = [];
  if (!draft.name) missing.push("имя");
  if (!draft.phone) missing.push("телефон");
  return missing;
}

export function serviceText(missing: string[], error = ""): string {
  if (error) return `${GREETING}\n\n${error}`;
  if (missing.length) return `${GREETING}\n\nНе хватает: ${missing.join(", ")}.`;
  return GREETING;
}
