import type { PresetColor } from "./palette";

export type NativeHighlightColor =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "default";

export const NATIVE_HIGHLIGHT_COLORS: readonly NativeHighlightColor[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
];

const NATIVE_EMOJI: Record<Exclude<NativeHighlightColor, "default">, string> = {
  red: "🔴",
  orange: "🟠",
  yellow: "🟡",
  green: "🟢",
  blue: "🔵",
  purple: "🟣",
};

// Obsidian 写入时统一使用圆形 emoji；识别时兼容方形变体。
const EMOJI_TO_COLOR: Record<string, Exclude<NativeHighlightColor, "default">> = {
  "🔴": "red",
  "🟥": "red",
  "🟠": "orange",
  "🟧": "orange",
  "🟡": "yellow",
  "🟨": "yellow",
  "🟢": "green",
  "🟩": "green",
  "🔵": "blue",
  "🟦": "blue",
  "🟣": "purple",
  "🟪": "purple",
};

export function isNativeHighlightColor(value: string): value is NativeHighlightColor {
  return value === "default" || Object.prototype.hasOwnProperty.call(NATIVE_EMOJI, value);
}

export function isNativeEmojiColor(
  value: NativeHighlightColor,
): value is Exclude<NativeHighlightColor, "default"> {
  return value !== "default";
}

export function nativeEmojiFor(name: NativeHighlightColor): string {
  return isNativeEmojiColor(name) ? NATIVE_EMOJI[name] : "";
}

export function parseNativeEmoji(value: string): {
  name: Exclude<NativeHighlightColor, "default">;
  length: number;
} | null {
  const emoji = value.slice(0, 2);
  const name = EMOJI_TO_COLOR[emoji];
  if (name === undefined) {
    return null;
  }
  return { name, length: 2 };
}

export function nativeToPreset(name: NativeHighlightColor): PresetColor {
  return name === "default" ? "yellow" : name;
}
