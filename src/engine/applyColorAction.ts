import { PRESET_PALETTE } from "../palette";
import type { ColorAction, ColorActionResult, EditorSelection } from "./types";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function applyColorAction(
  doc: string,
  selection: EditorSelection,
  action: ColorAction,
): ColorActionResult | null {
  if (selection.from < 0 || selection.to > doc.length || selection.from >= selection.to) {
    return null;
  }

  if (action.kind !== "set" || action.target !== "text" || typeof action.color !== "string") {
    return null;
  }

  const definition = PRESET_PALETTE[action.color];
  const selectedText = escapeHtml(doc.slice(selection.from, selection.to));
  const markup = `<span class="ct-fg-${action.color}" style="color:${definition.text.light}">${selectedText}</span>`;

  return {
    doc: doc.slice(0, selection.from) + markup + doc.slice(selection.to),
    replace: { from: selection.from, to: selection.to, text: markup },
    selection: { from: selection.from, to: selection.from + markup.length },
    notices: [],
  };
}
