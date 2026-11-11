import { normalizeHex } from "../hex";
import { PRESET_PALETTE, isPresetColor, type PresetColor } from "../palette";
import type { ColorAction, ColorActionResult, EditorSelection } from "./types";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type StoredColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string };

interface ManagedSpan {
  openStart: number;
  innerStart: number;
  innerEnd: number;
  closeEnd: number;
  inner: string;
  fg?: StoredColor;
  bg?: StoredColor;
  unmanageable: boolean;
}

const MANAGED_SPAN_PATTERN = /<span class="([^"]*)" style="([^"]*)">([\s\S]*?)<\/span>/g;

function readStyleValue(styleAttribute: string, property: string): string | undefined {
  for (const declaration of styleAttribute.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator === -1) {
      continue;
    }
    if (declaration.slice(0, separator).trim() === property) {
      return declaration.slice(separator + 1).trim();
    }
  }
  return undefined;
}

function parseCustomColor(
  styleAttribute: string,
  property: string,
): StoredColor | undefined {
  const value = readStyleValue(styleAttribute, property);
  if (value === undefined) {
    return undefined;
  }
  const hex = normalizeHex(value);
  return hex === null ? undefined : { kind: "custom", hex };
}

function parseManagedSpan(match: RegExpExecArray): ManagedSpan {
  const classAttribute = match[1] ?? "";
  const styleAttribute = match[2] ?? "";
  const inner = match[3] ?? "";
  const openStart = match.index;
  const openTagLength = match[0].indexOf(">") + 1;
  const innerStart = openStart + openTagLength;

  let fg: StoredColor | undefined;
  let bg: StoredColor | undefined;
  let unmanageable = false;

  for (const token of classAttribute.split(/\s+/)) {
    if (token.startsWith("ct-fg-")) {
      const name = token.slice("ct-fg-".length);
      if (isPresetColor(name)) {
        fg = { kind: "preset", name };
      } else if (name === "custom") {
        const custom = parseCustomColor(styleAttribute, "color");
        if (custom === undefined) {
          unmanageable = true;
        } else {
          fg = custom;
        }
      } else {
        unmanageable = true;
      }
    } else if (token.startsWith("ct-bg-")) {
      const name = token.slice("ct-bg-".length);
      if (isPresetColor(name)) {
        bg = { kind: "preset", name };
      } else if (name === "custom") {
        const custom = parseCustomColor(styleAttribute, "background-color");
        if (custom === undefined) {
          unmanageable = true;
        } else {
          bg = custom;
        }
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
  fg: StoredColor | undefined,
  bg: StoredColor | undefined,
  inner: string,
): string {
  const classes: string[] = [];
  const styles: string[] = [];

  if (fg !== undefined) {
    if (fg.kind === "preset") {
      classes.push(`ct-fg-${fg.name}`);
      styles.push(`color:${PRESET_PALETTE[fg.name].text.light}`);
    } else {
      classes.push("ct-fg-custom");
      styles.push(`color:${fg.hex}`);
    }
  }
  if (bg !== undefined) {
    if (bg.kind === "preset") {
      classes.push(`ct-bg-${bg.name}`);
      styles.push(`background-color:${PRESET_PALETTE[bg.name].background.light}`);
    } else {
      classes.push("ct-bg-custom");
      styles.push(`background-color:${bg.hex}`);
    }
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

  let setColor: StoredColor | undefined;
  if (action.kind === "set") {
    if (typeof action.color === "string") {
      if (!isPresetColor(action.color)) {
        return null;
      }
      setColor = { kind: "preset", name: action.color };
    } else {
      const hex = normalizeHex(action.color.hex);
      if (hex === null) {
        return null;
      }
      setColor = { kind: "custom", hex };
    }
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
      action.target === "text" ? setColor : undefined,
      action.target === "background" ? setColor : undefined,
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
        ? setColor
        : span.fg
      : action.target === "text"
        ? undefined
        : span.fg;
  const bg =
    action.kind === "set"
      ? action.target === "background"
        ? setColor
        : span.bg
      : action.target === "background"
        ? undefined
        : span.bg;

  const markup = buildSpan(fg, bg, span.inner);
  return buildResult(doc, span.openStart, span.closeEnd, markup);
}
