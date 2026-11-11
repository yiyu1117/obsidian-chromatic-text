import { normalizeHex } from "../hex";
import { PRESET_PALETTE, isPresetColor, type PresetColor } from "../palette";
import type { ColorAction, ColorActionResult, EditorSelection } from "./types";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type StoredColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string };

function sameStoredColor(
  left: StoredColor | undefined,
  right: StoredColor | undefined,
): boolean {
  if (left === undefined || right === undefined) {
    return left === right;
  }
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === "preset" && right.kind === "preset") {
    return left.name === right.name;
  }
  if (left.kind === "custom" && right.kind === "custom") {
    return left.hex === right.hex;
  }
  return false;
}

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

function buildOpenTag(
  fg: StoredColor | undefined,
  bg: StoredColor | undefined,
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

  return `<span class="${classes.join(" ")}" style="${styles.join(";")}">`;
}

type LineKind = "blank" | "table" | "table-separator" | "thematic-break" | "block" | "plain";

interface LineInfo {
  start: number;
  end: number;
  newlineStart: number;
  kind: LineKind;
  joinableToNext: boolean;
}

interface DocumentStructure {
  protectedMask: Uint8Array;
  joinableNewlineMask: Uint8Array;
}

interface RawLine {
  start: number;
  end: number;
  newlineStart: number;
  text: string;
}

const TABLE_SEPARATOR_CELL = /^\s*:?-+:?\s*$/;

function isEscapedAt(text: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && text.charAt(i) === "\\"; i--) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function hasUnescapedPipe(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charAt(i) === "|" && !isEscapedAt(text, i)) {
      return true;
    }
  }
  return false;
}

function isTableSeparator(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.includes("|")) {
    return false;
  }

  let inner = trimmed;
  if (inner.startsWith("|")) {
    inner = inner.slice(1);
  }
  if (inner.endsWith("|")) {
    inner = inner.slice(0, -1);
  }

  const cells = inner.split("|");
  return cells.length > 0 && cells.every((cell) => TABLE_SEPARATOR_CELL.test(cell));
}

function isThematicBreak(text: string): boolean {
  return /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(text);
}

function isSetextUnderline(text: string): boolean {
  return /^ {0,3}=+\s*$/.test(text);
}

function splitLines(doc: string): RawLine[] {
  const lines: RawLine[] = [];
  let lineStart = 0;

  for (let i = 0; i <= doc.length; i++) {
    if (i === doc.length || doc.charAt(i) === "\n") {
      let end = i;
      if (end > lineStart && doc.charAt(end - 1) === "\r") {
        end -= 1;
      }
      lines.push({
        start: lineStart,
        end,
        newlineStart: i,
        text: doc.slice(lineStart, end),
      });
      lineStart = i + 1;
    }
  }

  return lines;
}

function blockPrefixLength(text: string): { length: number; isBlock: boolean } {
  let i = 0;
  while (i < text.length && (text.charAt(i) === " " || text.charAt(i) === "\t")) {
    i += 1;
  }

  let isBlock = false;

  while (i < text.length && text.charAt(i) === ">") {
    isBlock = true;
    i += 1;
    if (text.charAt(i) === " " || text.charAt(i) === "\t") {
      i += 1;
    }
    while (i < text.length && (text.charAt(i) === " " || text.charAt(i) === "\t")) {
      i += 1;
    }
  }

  let heading = false;
  if (text.charAt(i) === "#") {
    let j = i;
    while (j < text.length && text.charAt(j) === "#") {
      j += 1;
    }
    const count = j - i;
    const followedBySpace =
      j === text.length || text.charAt(j) === " " || text.charAt(j) === "\t";
    if (count >= 1 && count <= 6 && followedBySpace) {
      i = j;
      while (i < text.length && (text.charAt(i) === " " || text.charAt(i) === "\t")) {
        i += 1;
      }
      heading = true;
      isBlock = true;
    }
  }

  if (!heading && i < text.length) {
    const listMatch = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/.exec(text.slice(i));
    if (listMatch) {
      i += listMatch[0].length;
      isBlock = true;

      const checkbox = /^\[[ xX]\](?:[ \t]+|$)/.exec(text.slice(i));
      if (checkbox) {
        i += checkbox[0].length;
      }
    }
  }

  return { length: i, isBlock };
}

function protectTableLine(
  doc: string,
  start: number,
  end: number,
  protect: (from: number, to: number) => void,
): void {
  let segmentStart = start;

  for (let i = start; i <= end; i++) {
    const isPipe = i < end && doc.charAt(i) === "|" && !isEscapedAt(doc, i);

    if (i === end || isPipe) {
      let contentStart = segmentStart;
      let contentEnd = i;

      while (
        contentStart < contentEnd &&
        (doc.charAt(contentStart) === " " || doc.charAt(contentStart) === "\t")
      ) {
        contentStart += 1;
      }
      while (
        contentEnd > contentStart &&
        (doc.charAt(contentEnd - 1) === " " || doc.charAt(contentEnd - 1) === "\t")
      ) {
        contentEnd -= 1;
      }

      if (segmentStart < contentStart) {
        protect(segmentStart, contentStart);
      }
      if (contentEnd < i) {
        protect(contentEnd, i);
      }
      if (isPipe) {
        protect(i, i + 1);
        segmentStart = i + 1;
      }
    }
  }
}

function buildStructure(doc: string): DocumentStructure {
  const rawLines = splitLines(doc);
  const pipeFlags = rawLines.map((line) => hasUnescapedPipe(line.text));
  const separatorFlags = rawLines.map((line) => isTableSeparator(line.text));
  const tableFlags = new Array<boolean>(rawLines.length).fill(false);

  let groupStart = 0;
  while (groupStart < rawLines.length) {
    if (!pipeFlags[groupStart]) {
      groupStart += 1;
      continue;
    }

    let groupEnd = groupStart;
    while (
      groupEnd < rawLines.length &&
      pipeFlags[groupEnd] &&
      (rawLines[groupEnd]?.text.trim() ?? "") !== ""
    ) {
      groupEnd += 1;
    }

    let hasSeparator = false;
    for (let i = groupStart; i < groupEnd; i++) {
      if (separatorFlags[i]) {
        hasSeparator = true;
      }
    }

    const firstText = rawLines[groupStart]?.text.trim() ?? "";
    const lastText = rawLines[groupEnd - 1]?.text.trim() ?? "";
    const looksLikeTable = firstText.startsWith("|") && lastText.endsWith("|");

    if (hasSeparator || looksLikeTable) {
      for (let i = groupStart; i < groupEnd; i++) {
        tableFlags[i] = true;
      }
    }

    groupStart = groupEnd;
  }

  const protectedMask = new Uint8Array(doc.length);
  const joinableNewlineMask = new Uint8Array(doc.length);
  const lineInfos: LineInfo[] = [];

  const protect = (from: number, to: number): void => {
    for (let p = Math.max(0, from); p < to && p < doc.length; p++) {
      protectedMask[p] = 1;
    }
  };

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (raw === undefined) {
      continue;
    }

    let kind: LineKind;

    if (raw.text.trim() === "") {
      kind = "blank";
      protect(raw.start, raw.end);
    } else if (separatorFlags[i]) {
      kind = "table-separator";
      protect(raw.start, raw.end);
    } else if (isThematicBreak(raw.text) || isSetextUnderline(raw.text)) {
      kind = "thematic-break";
      protect(raw.start, raw.end);
    } else if (tableFlags[i]) {
      kind = "table";
      protectTableLine(doc, raw.start, raw.end, protect);
    } else {
      const prefix = blockPrefixLength(raw.text);
      if (prefix.length > 0) {
        protect(raw.start, raw.start + prefix.length);
      }
      kind = prefix.isBlock ? "block" : "plain";
    }

    lineInfos.push({
      start: raw.start,
      end: raw.end,
      newlineStart: raw.newlineStart,
      kind,
      joinableToNext: false,
    });
  }

  for (let i = 0; i < lineInfos.length - 1; i++) {
    const current = lineInfos[i];
    const next = lineInfos[i + 1];
    if (
      current !== undefined &&
      next !== undefined &&
      current.kind === "plain" &&
      next.kind === "plain" &&
      current.end > current.start &&
      next.end > next.start
    ) {
      current.joinableToNext = true;

      const newline = current.newlineStart;
      if (newline < doc.length) {
        if (doc.charAt(newline) === "\n") {
          joinableNewlineMask[newline] = 1;
        } else if (doc.charAt(newline) === "\r") {
          joinableNewlineMask[newline] = 1;
          if (newline + 1 < doc.length && doc.charAt(newline + 1) === "\n") {
            joinableNewlineMask[newline + 1] = 1;
          }
        }
      }
    }
  }

  return { protectedMask, joinableNewlineMask };
}

function isSelectionValid(doc: string, selection: EditorSelection): boolean {
  return (
    Number.isInteger(selection.from) &&
    Number.isInteger(selection.to) &&
    selection.from >= 0 &&
    selection.to <= doc.length &&
    selection.from < selection.to
  );
}

export function applyColorAction(
  doc: string,
  selection: EditorSelection,
  action: ColorAction,
): ColorActionResult | null {
  if (!isSelectionValid(doc, selection)) {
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

  const spans = scanManagedSpans(doc);

  let replaceFrom = selection.from;
  let replaceTo = selection.to;
  for (const span of spans) {
    if (span.openStart < selection.to && span.closeEnd > selection.from) {
      replaceFrom = Math.min(replaceFrom, span.openStart);
      replaceTo = Math.max(replaceTo, span.closeEnd);
    }
  }

  const affected = spans.filter(
    (span) => span.openStart < replaceTo && span.closeEnd > replaceFrom,
  );
  if (affected.some((span) => span.unmanageable || span.inner.includes("<span"))) {
    return null;
  }

  const structure = buildStructure(doc);
  const fgAt = new Array<StoredColor | undefined>(doc.length).fill(undefined);
  const bgAt = new Array<StoredColor | undefined>(doc.length).fill(undefined);
  const markupMask = new Uint8Array(doc.length);
  const insideManagedMask = new Uint8Array(doc.length);

  for (const span of affected) {
    for (let p = span.openStart; p < span.innerStart && p < doc.length; p++) {
      markupMask[p] = 1;
    }
    for (let p = span.innerEnd; p < span.closeEnd && p < doc.length; p++) {
      markupMask[p] = 1;
    }
    for (let p = span.innerStart; p < span.innerEnd && p < doc.length; p++) {
      fgAt[p] = span.fg;
      bgAt[p] = span.bg;
      insideManagedMask[p] = 1;
    }
  }

  const isSelected = (position: number): boolean =>
    position >= selection.from && position < selection.to;

  const isColorable = (position: number): boolean => {
    if (markupMask[position] === 1 || structure.protectedMask[position] === 1) {
      return false;
    }
    const char = doc.charAt(position);
    if (char === "\n" || char === "\r") {
      return structure.joinableNewlineMask[position] === 1;
    }
    return true;
  };

  let contentSelected = 0;
  let targetPresent = 0;
  for (let p = replaceFrom; p < replaceTo; p++) {
    if (!isSelected(p) || !isColorable(p)) {
      continue;
    }
    const char = doc.charAt(p);
    if (char !== "\n" && char !== "\r") {
      contentSelected += 1;
    }
    if (action.kind === "clear") {
      const current = action.target === "text" ? fgAt[p] : bgAt[p];
      if (current !== undefined) {
        targetPresent += 1;
      }
    }
  }

  if (contentSelected === 0) {
    return null;
  }
  if (action.kind === "clear" && targetPresent === 0) {
    return null;
  }

  for (let p = replaceFrom; p < replaceTo; p++) {
    if (!isSelected(p) || !isColorable(p)) {
      continue;
    }
    if (action.kind === "set") {
      if (action.target === "text") {
        fgAt[p] = setColor;
      } else {
        bgAt[p] = setColor;
      }
    } else if (action.target === "text") {
      fgAt[p] = undefined;
    } else {
      bgAt[p] = undefined;
    }
  }

  const parts: string[] = [];
  let hasOpenSpan = false;
  let openFg: StoredColor | undefined;
  let openBg: StoredColor | undefined;

  const closeSpan = (): void => {
    if (hasOpenSpan) {
      parts.push("</span>");
      hasOpenSpan = false;
    }
    openFg = undefined;
    openBg = undefined;
  };

  const ensureSpan = (fg: StoredColor | undefined, bg: StoredColor | undefined): void => {
    if (
      hasOpenSpan &&
      sameStoredColor(fg, openFg) &&
      sameStoredColor(bg, openBg)
    ) {
      return;
    }
    closeSpan();
    if (fg !== undefined || bg !== undefined) {
      parts.push(buildOpenTag(fg, bg));
      hasOpenSpan = true;
      openFg = fg;
      openBg = bg;
    }
  };

  for (let p = replaceFrom; p < replaceTo; p++) {
    if (markupMask[p] === 1) {
      continue;
    }

    const char = doc.charAt(p);

    if (structure.protectedMask[p] === 1) {
      closeSpan();
      parts.push(char);
      continue;
    }

    if (char === "\n" || char === "\r") {
      if (structure.joinableNewlineMask[p] === 1) {
        ensureSpan(fgAt[p], bgAt[p]);
        parts.push(char);
      } else {
        closeSpan();
        parts.push(char);
      }
      continue;
    }

    const fg = fgAt[p];
    const bg = bgAt[p];
    ensureSpan(fg, bg);

    const needsEscape =
      isSelected(p) &&
      insideManagedMask[p] === 0 &&
      (fg !== undefined || bg !== undefined);

    parts.push(needsEscape ? escapeHtml(char) : char);
  }

  closeSpan();

  const text = parts.join("");
  return {
    doc: doc.slice(0, replaceFrom) + text + doc.slice(replaceTo),
    replace: { from: replaceFrom, to: replaceTo, text },
    selection: { from: replaceFrom, to: replaceFrom + text.length },
    notices: [],
  };
}
