export type PresetColor = "red";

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
};

export const PRESET_COLORS: readonly PresetColorDefinition[] = Object.values(PRESET_PALETTE);
