import { scrub } from "./redact.js";
import type { LocalGet } from "./local.js";

export const toolNames = ["list_candidates", "get_candidate", "search", "get_today_summary", "list_tasks"] as const;

export async function callTool(get: LocalGet, name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "list_candidates":
      return scrub(await get(`/v1/candidates${args.archived ? "?archived=1" : ""}`));
    case "get_candidate":
      return scrub(await get(`/v1/candidates/${encodeURIComponent(String(args.id || ""))}`));
    case "search":
      return scrub(await get(`/v1/search?q=${encodeURIComponent(String(args.q || "").slice(0, 200))}`));
    case "get_today_summary":
      return scrub(await get("/v1/today"));
    case "list_tasks":
      return scrub(await get(`/v1/tasks?filter=${encodeURIComponent(String(args.filter || "active"))}`));
    default:
      throw new Error("Неизвестный инструмент");
  }
}
