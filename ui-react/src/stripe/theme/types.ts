export type DesignSystemId = "classic" | "stripe";
export type ColorScheme = "light" | "dark";

export type WorkSpaceBridge = {
  getDesignSystem?: () => DesignSystemId | Promise<DesignSystemId>;
  setDesignSystem?: (id: DesignSystemId) => void;
  getColorScheme?: () => ColorScheme | Promise<ColorScheme>;
  setColorScheme?: (scheme: ColorScheme) => void;
};

export const DESIGN_STORAGE_KEY = "workspace.designSystem";
export const SCHEME_STORAGE_KEY = "workspace.colorScheme";
export const SETTINGS_EVENT = "workspace-settings";

export type SettingsDetail = {
  design?: DesignSystemId;
  scheme?: ColorScheme;
};

declare global {
  interface Window {
    workSpaceBridge?: WorkSpaceBridge;
  }
}

export function isDesignId(value: unknown): value is DesignSystemId {
  return value === "classic" || value === "stripe";
}

export function isScheme(value: unknown): value is ColorScheme {
  return value === "light" || value === "dark";
}
