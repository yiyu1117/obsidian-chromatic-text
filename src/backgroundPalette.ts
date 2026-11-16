import type { InspectedColor } from "./engine/inspectSelection";
import type { ColorAction } from "./engine/types";
import type { NativeHighlightColor } from "./nativeHighlight";
import { PRESET_COLORS } from "./palette";

export type BackgroundPresetName = NativeHighlightColor | "cyan" | "pink" | "gray";

export interface BackgroundPresetDefinition {
  readonly name: BackgroundPresetName;
  readonly label: string;
}

// 顺序：高亮（默认）、红、橙、黄、绿、青、蓝、紫、粉、灰。
export const BACKGROUND_PRESETS: readonly BackgroundPresetDefinition[] = [
  { name: "default", label: "高亮（默认）" },
  ...PRESET_COLORS.map((preset) => ({
    name: preset.name as BackgroundPresetName,
    label: preset.label,
  })),
];

const NATIVE_NAMES: ReadonlySet<string> = new Set([
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
]);

export function isNativeBackgroundPreset(
  name: BackgroundPresetName,
): name is NativeHighlightColor {
  return name === "default" || NATIVE_NAMES.has(name);
}

export function backgroundPresetAction(name: BackgroundPresetName): ColorAction {
  if (isNativeBackgroundPreset(name)) {
    return {
      kind: "set",
      target: "background",
      color: { kind: "native", name },
    };
  }
  return {
    kind: "set",
    target: "background",
    color: name,
  };
}

export function isCurrentBackgroundPreset(
  current: InspectedColor,
  name: BackgroundPresetName,
): boolean {
  if (name === "default") {
    return current.kind === "native" && current.name === "default";
  }
  if (current.kind === "preset" || current.kind === "native") {
    return current.name === name;
  }
  return false;
}
