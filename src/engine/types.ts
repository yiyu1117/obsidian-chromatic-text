import type { NativeHighlightColor } from "../nativeHighlight";
import type { PresetColor } from "../palette";

export type ColorTarget = "text" | "background";

export interface CustomColor {
  readonly hex: string;
}

export interface NativeColor {
  readonly kind: "native";
  readonly name: NativeHighlightColor;
}

export type ColorValue = PresetColor | CustomColor | NativeColor;

export type ColorAction =
  | { kind: "set"; target: ColorTarget; color: ColorValue }
  | { kind: "clear"; target: ColorTarget };

export interface ColorActionOptions {
  nativeHighlights?: boolean;
}

export type NoticeKind = "math" | "wikilink" | "inline-code";

export interface EditorSelection {
  from: number;
  to: number;
}

export interface TextReplacement {
  from: number;
  to: number;
  text: string;
}

export interface ColorActionResult {
  doc: string;
  replace: TextReplacement;
  selection: EditorSelection;
  notices: NoticeKind[];
  /** 同色操作为 false，调用方应跳过文本替换以避免无意义的撤销记录。 */
  changed?: boolean;
}
