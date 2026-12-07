import { themeVariables, type ThemeName } from "./tokens";

const applied = new Set<string>();

/** Writes theme variables on the island host only; the document root stays untouched. */
export function applyTheme(host: HTMLElement, theme: ThemeName): void {
  const variables = themeVariables(theme);
  host.dataset.theme = theme;
  for (const name of applied) {
    if (!(name in variables)) host.style.removeProperty(name);
  }
  for (const [name, value] of Object.entries(variables)) {
    host.style.setProperty(name, value);
    applied.add(name);
  }
}
