export type ThemeName = "glass" | "paper";

export const glassColor = {
  "--bg": "#211e1b00",
  "--side": "#282728a1",
  "--panel": "#292827b8",
  "--raise": "#ffffff0c",
  "--hover": "#ffffff16",
  "--line": "#ffffff21",
  "--line2": "#ffffff2c",
  "--line3": "#ffffff49",
  "--tx": "#fffaf3",
  "--tx2": "#e7e0d6",
  "--mu": "#c6bfb5",
  "--ac": "#8cbdfd",
  "--acs": "#8cbdfd25",
  "--acl": "#8cbdfd50",
  "--acx": "#17283f",
  "--rowh": "#ffffff09",
} as const;

export const glassAccent = {
  graphite: { "--ac": "#8cbdfd", "--acs": "#8cbdfd25", "--acx": "#17283f" },
  indigo: { "--ac": "#b3a7eb", "--acs": "#b3a7eb25", "--acx": "#27223e" },
  emerald: { "--ac": "#92d8b1", "--acs": "#92d8b125", "--acx": "#193327" },
  amber: { "--ac": "#e6c38b", "--acs": "#e6c38b25", "--acx": "#3a2b16" },
} as const;

export const glassStatus = {
  "--s-work": "#3987e5",
  "--s-miss": "#c98500",
  "--s-docs": "#9085e9",
  "--s-house": "#d95926",
  "--s-hired": "#199e70",
  "--s-lost": "#e66767",
  "--s-ref": "#7d8597",
} as const;

export const paperColor = {
  "--desk": "#e6d5c3",
  "--paper": "#f7f1e7",
  "--slip": "#fffaf4",
  "--ink": "#2c261f",
  "--muted": "#6f6256",
  "--faint": "#8f8174",
  "--line": "#e3d5c6",
  "--chip": "#efe4d4",
  "--nav": "#dccbb6",
  "--nav-on": "#2c261f",
  "--over": "#2c261f59",
  "--bg": "#e6d5c3",
  "--side": "#dccbb6",
  "--panel": "#f7f1e7",
  "--raise": "#fffaf4",
  "--hover": "#efe4d4",
  "--line2": "#d4c4b2",
  "--line3": "#b7a594",
  "--tx": "#2c261f",
  "--tx2": "#6f6256",
  "--mu": "#8f8174",
  "--ac": "#8a5a32",
  "--acs": "#f0e2d2",
  "--acl": "#e4d0ba",
  "--acx": "#fffaf4",
  "--rowh": "#f3e9dc",
} as const;

export const paperStatus = {
  "--s-work": "#2a78d6",
  "--s-miss": "#b07800",
  "--s-docs": "#6250d6",
  "--s-house": "#d4561f",
  "--s-hired": "#12895e",
  "--s-lost": "#d43d3c",
  "--s-ref": "#8a8f9c",
} as const;

export const fontFamily = "system-ui, -apple-system, BlinkMacSystemFont, sans-serif";

export const radius = { card: "22px", control: "13px" } as const;

export const space = { xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "24px" } as const;

export const typeScale = { display: "30px", title: "15px", body: "13px", caption: "11px" } as const;

export function themeVariables(theme: ThemeName): Record<string, string> {
  const color = theme === "glass" ? glassColor : paperColor;
  const status = theme === "glass" ? glassStatus : paperStatus;
  return {
    ...color,
    ...status,
    "--ws-font": fontFamily,
    "--r": radius.card,
    "--r-s": radius.control,
    "--space-sm": space.sm,
    "--space-md": space.md,
    "--space-lg": space.lg,
    "--space-xl": space.xl,
    "--type-title": typeScale.title,
    "--type-body": typeScale.body,
    "--type-caption": typeScale.caption,
  };
}
