import { PRESET_PALETTE, isPresetColor, type PresetColor } from "../palette";
import type { ColorAction, ColorActionResult, EditorSelection } from "./types";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

interface ManagedSpan {
  openStart: number;
  innerStart: number;
  innerEnd: number;
  closeEnd: number;
  inner: string;
  fg?: PresetColor;
  bg?: PresetColor;
  unmanageable: boolean;
}

const MANAGED_SPAN_PATTERN = /<span class="([^"]*)" style="[^"]*">([\s\S]*?)<\/span>/g;

function parseManagedSpan(match: RegExpExecArray): ManagedSpan {
  const classAttribute = match[1] ?? "";
  const inner = match[2] ?? "";
  const openStart = match.index;
  const openTagLength = match[0].indexOf(">") + 1;
  const innerStart = openStart + openTagLength;

  let fg: PresetColor | undefined;
  let bg: PresetColor | undefined;
  let unmanageable = false;

  for (const token of classAttribute.split(/\s+/)) {
    if (token.startsWith("ct-fg-")) {
      const name = token.slice("ct-fg-".length);
      if (isPresetColor(name)) {
        fg = name;
      } else {
        unmanageable = true;
      }
    } else if (token.startsWith("ct-bg-")) {
      const name = token.slice("ct-bg-".length);
      if (isPresetColor(name)) {
        bg = name;
      } else {
        unmanageable = true;
      }
    }
  }

  return {
    openStart,
    innerStart,
    innerEnd: innerStart + inner.length,
    closeEnd: openStart + match[0].length,
    inner,
    fg,
    bg,
    unmanageable,
  };
}

function scanManagedSpans(doc: string): ManagedSpan[] {
  const spans: ManagedSpan[] = [];
  const pattern = new RegExp(MANAGED_SPAN_PATTERN.source, "g");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(doc)) !== null) {
    const span = parseManagedSpan(match);
    if (span.fg !== undefined || span.bg !== undefined || span.unmanageable) {
      spans.push(span);
    }
  }
  return spans;
}

function buildSpan(
  fg: PresetColor | undefined,
  bg: PresetColor | undefined,
  inner: string,
): string {
  const classes: string[] = [];
  const styles: string[] = [];

  if (fg !== undefined) {
    classes.push(`ct-fg-${fg}`);
    styles.push(`color:${PRESET_PALETTE[fg].text.light}`);
  }
  if (bg !== undefined) {
    classes.push(`ct-bg-${bg}`);
    styles.push(`background-color:${PRESET_PALETTE[bg].background.light}`);
  }

  if (classes.length === 0) {
    return inner;
  }

  return `<span class="${classes.join(" ")}" style="${styles.join(";")}">${inner}</span>`;
}

function buildResult(
  doc: string,
  from: number,
  to: number,
  text: string,
): ColorActionResult {
  return {
    doc: doc.slice(0, from) + text + doc.slice(to),
    replace: { from, to, text },
    selection: { from, to: from + text.length },
    notices: [],
  };
}

export function applyColorAction(
  doc: string,
  selection: EditorSelection,
  action: ColorAction,
): ColorActionResult | null {
  if (
    !Number.isInteger(selection.from) ||
    !Number.isInteger(selection.to) ||
    selection.from < 0 ||
    selection.to > doc.length ||
    selection.from >= selection.to
  ) {
    return null;
  }

  let colorName: PresetColor | undefined;
  if (action.kind === "set") {
    if (typeof action.color !== "string" || !isPresetColor(action.color)) {
      return null;
    }
    colorName = action.color;
  }

  const overlapping = scanManagedSpans(doc).filter(
    (span) => span.openStart < selection.to && span.closeEnd > selection.from,
  );

  if (overlapping.some((span) => span.unmanageable || span.inner.includes("<span"))) {
    return null;
  }
  if (overlapping.length > 1) {
    return null;
  }

  const span = overlapping[0];
  if (span === undefined) {
    if (action.kind === "clear") {
      return null;
    }
    const markup = buildSpan(
      action.target === "text" ? colorName : undefined,
      action.target === "background" ? colorName : undefined,
      escapeHtml(doc.slice(selection.from, selection.to)),
    );
    return buildResult(doc, selection.from, selection.to, markup);
  }

  const matchesInner =
    selection.from === span.innerStart && selection.to === span.innerEnd;
  const matchesWhole =
    selection.from === span.openStart && selection.to === span.closeEnd;
  if (!matchesInner && !matchesWhole) {
    return null;
  }

  if (
    action.kind === "clear" &&
    (action.target === "text" ? span.fg : span.bg) === undefined
  ) {
    return null;
  }

  const fg =
    action.kind === "set"
      ? action.target === "text"
        ? colorName
        : span.fg
      : action.target === "text"
        ? undefined
        : span.fg;
  const bg =
    action.kind === "set"
      ? action.target === "background"
        ? colorName
        : span.bg
      : action.target === "background"
        ? undefined
        : span.bg;

  const markup = buildSpan(fg, bg, span.inner);
  return buildResult(doc, span.openStart, span.closeEnd, markup);
}
