const banned = new Set(["phone", "inn", "snils", "messengerContact", "jumpNo", "kugoNo", "fact", "note", "notes"]);

export function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (!value || typeof value !== "object") return value;
  const clean: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (banned.has(key)) continue;
    clean[key] = scrub(item);
  }
  return clean;
}
