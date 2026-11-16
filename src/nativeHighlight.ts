import type { PresetColor } from "./palette";

export const NATIVE_EMOJI_COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
] as const;

export type NativeEmojiColor = (typeof NATIVE_EMOJI_COLORS)[number];

export type NativeHighlightColor = NativeEmojiColor | "default";

const NATIVE_EMOJI: Record<NativeEmojiColor, string> = {
  red: "🔴",
  orange: "🟠",
  yellow: "🟡",
  green: "🟢",
  blue: "🔵",
  purple: "🟣",
};

// Obsidian 写入时统一使用圆形 emoji；识别时兼容方形变体。
const EMOJI_TO_COLOR: Record<string, NativeEmojiColor> = {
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
): value is NativeEmojiColor {
  return value !== "default";
}

export function nativeEmojiFor(name: NativeHighlightColor): string {
  return isNativeEmojiColor(name) ? NATIVE_EMOJI[name] : "";
}

export function parseNativeEmoji(value: string): {
  name: NativeEmojiColor;
  length: number;
} | null {
  const emoji = value.slice(0, 2);
  const name = EMOJI_TO_COLOR[emoji];
  if (name === undefined) {
    return null;
  }
  return { name, length: 2 };
}

/** 原生颜色无法使用 span 背景时的回退色：默认高亮回退为黄色。 */
export function nativeFallbackPreset(name: NativeHighlightColor): PresetColor {
  return name === "default" ? "yellow" : name;
}
