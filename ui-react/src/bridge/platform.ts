import { platformActions, type PlatformAction } from "./actions";

const knownActions = new Set<string>(platformActions);

export type { PlatformAction };
export { platformActions };

/** Reply-promise wrapper for the single WKScriptMessageHandler named platform. */
export function platform<T = unknown>(action: PlatformAction, extra: Record<string, unknown> = {}): Promise<T> {
  if (!knownActions.has(action)) return Promise.reject(new Error("Неизвестное действие"));
  const bridge = globalThis.window?.webkit?.messageHandlers?.platform;
  if (!bridge) return Promise.reject(new Error("Мост platform недоступен"));
  return bridge.postMessage({ ...extra, action }) as Promise<T>;
}
