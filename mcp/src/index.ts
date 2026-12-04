import { createServer, type IncomingMessage } from "node:http";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { localGet } from "./local.js";
import { callTool } from "./tools.js";

const support = join(homedir(), "Library", "Application Support", "Work Space 1.0");
const publicToken = (process.env.MCP_PUBLIC_TOKEN || readOptional(join(support, "mcp-public.token"))).trim();
const localToken = (process.env.WORKSPACE_LOCAL_TOKEN || readOptional(join(support, "local-read.token"))).trim();
const localPort = (process.env.WORKSPACE_LOCAL_PORT || readOptional(join(support, "local-read.port")) || "8765").trim();
if (!publicToken || !localToken) {
  console.error("MCP needs MCP_PUBLIC_TOKEN and the local read token file. Tokens are not printed.");
  process.exit(1);
}
const get = localGet(`http://127.0.0.1:${localPort}/`, localToken);

function readOptional(path: string): string {
  try { return readFileSync(path, "utf8"); } catch { return ""; }
}

function server(): McpServer {
  const mcp = new McpServer({ name: "work-space", version: "1.8.8" });
  const reply = async (name: string, args: Record<string, unknown>) => ({
    content: [{ type: "text" as const, text: JSON.stringify(await callTool(get, name, args)) }]
  });
  mcp.registerTool("list_candidates", { description: "Рабочие карточки без телефона, документов и сумм", inputSchema: { archived: z.boolean().optional() } }, async (args) => reply("list_candidates", args));
  mcp.registerTool("get_candidate", { description: "Одна карточка и её открытые задачи", inputSchema: { id: z.string() } }, async (args) => reply("get_candidate", args));
  mcp.registerTool("search", { description: "Поиск по имени, проекту и заголовку задачи", inputSchema: { q: z.string() } }, async (args) => reply("search", args));
  mcp.registerTool("get_today_summary", { description: "Сводка на сегодня без сумм ФОТ", inputSchema: {} }, async () => reply("get_today_summary", {}));
  mcp.registerTool("list_tasks", { description: "Задачи без личных номеров", inputSchema: { filter: z.string().optional() } }, async (args) => reply("list_tasks", args));
  return mcp;
}

const http = createServer(async (request, response) => {
  if (!authorized(request)) {
    response.writeHead(401).end();
    return;
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  const mcp = server();
  response.on("close", () => { transport.close(); mcp.close(); });
  await mcp.connect(transport);
  await transport.handleRequest(request, response, await body(request));
});
http.listen(8787, "127.0.0.1");

function authorized(request: IncomingMessage): boolean {
  const header = request.headers.authorization || "";
  return header === `Bearer ${publicToken}`;
}

async function body(request: IncomingMessage): Promise<unknown> {
  if (request.method === "GET" || request.method === "DELETE") return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : undefined;
}
