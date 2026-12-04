import assert from "node:assert/strict";
import { callTool } from "./tools.js";
import type { LocalGet } from "./local.js";

const secret = { phone: "+79990001122", inn: "123456789012", snils: "123-456-789 00", messengerContact: "@secret", note: "заметка-секрет", fact: 99999 };
const get: LocalGet = async (path) => {
  if (path.startsWith("/v1/candidates/c1")) return { id: "c1", name: "Анна", ...secret };
  if (path.startsWith("/v1/search")) return { hits: [{ kind: "candidate", id: "c1", title: "Анна", subtitle: "В работе", ...secret }] };
  if (path.startsWith("/v1/today")) return { counts: { open: 1 }, gaps: [{ project: "Склад", from: "2026-11-02", to: "2026-11-08", fact: 99999 }] };
  if (path.startsWith("/v1/tasks")) return { rows: [{ id: "t1", title: "Проверить", personName: "Анна", phone: "+79990001122" }] };
  return { candidates: [{ id: "c1", name: "Анна", ...secret }] };
};

const names = ["list_candidates", "get_candidate", "search", "get_today_summary", "list_tasks"] as const;
for (const name of names) {
  const text = JSON.stringify(await callTool(get, name, { id: "c1", q: "Анна", filter: "active" }));
  for (const leak of ["+79990001122", "123456789012", "123-456-789 00", "@secret", "заметка-секрет", "99999"]) {
    assert.equal(text.includes(leak), false, `${name} kept ${leak}`);
  }
}
const today = await callTool(get, "get_today_summary", {}) as { gaps: Array<{ project: string }> };
assert.equal(today.gaps[0].project, "Склад");
console.log("PASS: MCP tools drop phone, INN, SNILS, messenger contact, notes and payroll amounts");
