export type PresetColor =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "purple"
  | "pink"
  | "gray";

export interface ThemeColorPair {
  readonly light: string;
  readonly dark: string;
}

export interface PresetColorDefinition {
  readonly name: PresetColor;
  readonly label: string;
  readonly text: ThemeColorPair;
  readonly background: ThemeColorPair;
}

export const PRESET_PALETTE: Record<PresetColor, PresetColorDefinition> = {
  red: {
    name: "red",
    label: "红",
    text: { light: "#d32f2f", dark: "#ff6b6b" },
    background: { light: "#ffe3e3", dark: "#4a2020" },
  },
  orange: {
    name: "orange",
    label: "橙",
    text: { light: "#e8590c", dark: "#ffa94d" },
    background: { light: "#ffe8cc", dark: "#4a2a10" },
  },
  yellow: {
    name: "yellow",
    label: "黄",
    text: { light: "#b08800", dark: "#ffd43b" },
    background: { light: "#fff3bf", dark: "#443a10" },
  },
  green: {
    name: "green",
    label: "绿",
    text: { light: "#2b8a3e", dark: "#69db7c" },
    background: { light: "#d3f9d8", dark: "#1a3a22" },
  },
  cyan: {
    name: "cyan",
    label: "青",
    text: { light: "#0b7285", dark: "#66d9e8" },
    background: { light: "#c5f6fa", dark: "#12353a" },
  },
  blue: {
    name: "blue",
    label: "蓝",
    text: { light: "#1971c2", dark: "#74c0fc" },
    background: { light: "#d0ebff", dark: "#163045" },
  },
  purple: {
    name: "purple",
    label: "紫",
    text: { light: "#7048e8", dark: "#b197fc" },
    background: { light: "#e5dbff", dark: "#2e2450" },
  },
  pink: {
    name: "pink",
    label: "粉",
    text: { light: "#c2255c", dark: "#f783ac" },
    background: { light: "#fcc2d7", dark: "#441f30" },
  },
  gray: {
    name: "gray",
    label: "灰",
    text: { light: "#495057", dark: "#adb5bd" },
    background: { light: "#f1f3f5", dark: "#2f3136" },
  },
};

export const PRESET_COLORS: readonly PresetColorDefinition[] = Object.values(PRESET_PALETTE);

export function isPresetColor(value: string): value is PresetColor {
  return Object.prototype.hasOwnProperty.call(PRESET_PALETTE, value);
}
