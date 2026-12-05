import {
  DESIGN_STORAGE_KEY,
  SCHEME_STORAGE_KEY,
  isDesignId,
  isScheme,
  type ColorScheme,
  type DesignSystemId,
} from "./types";

function queryValue(name: string): string | null {
  if (typeof location === "undefined") return null;
  return new URLSearchParams(location.search).get(name);
}

export function readStoredDesign(): DesignSystemId | null {
  const fromQuery = queryValue("design");
  if (isDesignId(fromQuery)) return fromQuery;
  try {
    const stored = localStorage.getItem(DESIGN_STORAGE_KEY);
    if (isDesignId(stored)) return stored;
  } catch {
    /* private mode */
  }
  return null;
}

export function readDesignSync(): DesignSystemId {
  return readStoredDesign() ?? "classic";
}

export function readStoredScheme(): ColorScheme | null {
  const fromQuery = queryValue("scheme");
  if (isScheme(fromQuery)) return fromQuery;
  try {
    const stored = localStorage.getItem(SCHEME_STORAGE_KEY);
    if (isScheme(stored)) return stored;
  } catch {
    /* private mode */
  }
  return null;
}

export function readSchemeSync(): ColorScheme {
  return readStoredScheme() ?? "light";
}

export function writeDesign(id: DesignSystemId): void {
  try {
    localStorage.setItem(DESIGN_STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
  window.workSpaceBridge?.setDesignSystem?.(id);
}

export function writeScheme(scheme: ColorScheme): void {
  try {
    localStorage.setItem(SCHEME_STORAGE_KEY, scheme);
  } catch {
    /* ignore */
  }
  window.workSpaceBridge?.setColorScheme?.(scheme);
}

export async function readDesignFromBridge(): Promise<DesignSystemId | null> {
  const reader = window.workSpaceBridge?.getDesignSystem;
  if (!reader) return null;
  const value = await reader();
  return isDesignId(value) ? value : null;
}

export async function readSchemeFromBridge(): Promise<ColorScheme | null> {
  const reader = window.workSpaceBridge?.getColorScheme;
  if (!reader) return null;
  const value = await reader();
  return isScheme(value) ? value : null;
}
