import type { PresetColor } from "../palette";

export type ColorTarget = "text" | "background";

export interface CustomColor {
  readonly hex: string;
}

export type ColorValue = PresetColor | CustomColor;

export type ColorAction =
  | { kind: "set"; target: ColorTarget; color: ColorValue }
  | { kind: "clear"; target: ColorTarget };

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
}
