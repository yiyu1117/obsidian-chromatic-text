import { normalizeHex } from "../hex";
import { PRESET_PALETTE, isPresetColor, type PresetColor } from "../palette";
import type {
  ColorAction,
  ColorActionResult,
  EditorSelection,
  NoticeKind,
} from "./types";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type StoredColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string }
  | { kind: "legacy"; raw: string };

interface SpanExtras {
  classes: string[];
  attrs: string[];
  styles: string[];
}

interface ManagedSpan {
  openStart: number;
  innerStart: number;
  innerEnd: number;
  closeEnd: number;
  inner: string;
  fg?: StoredColor;
  bg?: StoredColor;
  extras: SpanExtras;
  unmanageable: boolean;
}

const INLINE_HTML_TAG = /^<\/?[a-zA-Z][^>]*>/;
const OPEN_TAG_PATTERN = /<(span|font)\b([^>]*)>/gi;

function colorKey(value: StoredColor | undefined): string {
  if (value === undefined) {
    return "";
  }
  if (value.kind === "preset") {
    return `preset:${value.name}`;
  }
  if (value.kind === "custom") {
    return `custom:${value.hex}`;
  }
  return `legacy:${value.raw}`;
}

function parseCustomColor(value: string | undefined): StoredColor | undefined {
  if (value === undefined) {
    return undefined;
  }
  const hex = normalizeHex(value);
  return hex === null ? undefined : { kind: "custom", hex };
}

function extrasKey(extras: SpanExtras | undefined): string {
  if (
    extras === undefined ||
    (extras.classes.length === 0 && extras.attrs.length === 0 && extras.styles.length === 0)
  ) {
    return "";
  }
  return `${extras.classes.join(" ")}|${extras.attrs.join(" ")}|${extras.styles.join(";")}`;
}

interface ParsedAttributes {
  classes: string[];
  styles: string[];
  attrs: string[];
  color?: string;
  backgroundColor?: string;
}

function parseAttributes(raw: string, tagName: "span" | "font"): ParsedAttributes {
  const parsed: ParsedAttributes = { classes: [], styles: [], attrs: [] };
  const pattern =
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(raw)) !== null) {
    const name = (match[1] ?? "").toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";

    if (name === "class") {
      parsed.classes.push(...value.split(/\s+/).filter((token) => token !== ""));
    } else if (name === "style") {
      for (const declaration of value.split(";")) {
        const colon = declaration.indexOf(":");
        if (colon < 0) {
          const trimmed = declaration.trim();
          if (trimmed !== "") {
            parsed.styles.push(trimmed);
          }
          continue;
        }
        const property = declaration.slice(0, colon).trim();
        const propertyValue = declaration.slice(colon + 1).trim();
        if (propertyValue === "") {
          continue;
        }
        const lower = property.toLowerCase();
        if (lower === "color") {
          parsed.color = propertyValue;
        } else if (lower === "background-color") {
          parsed.backgroundColor = propertyValue;
        } else {
          parsed.styles.push(`${property}:${propertyValue}`);
        }
      }
    } else if (name === "color" && tagName === "font") {
      parsed.color = value;
    } else {
      parsed.attrs.push(match[0].trim());
    }
  }

  return parsed;
}

function findMatchingClose(
  doc: string,
  tagName: "span" | "font",
  from: number,
): { innerEnd: number; closeEnd: number; nested: boolean } | null {
  const openPattern = tagName === "span" ? /<span\b/gi : /<font\b/gi;
  const closePattern = tagName === "span" ? /<\/span>/gi : /<\/font>/gi;
  let depth = 1;
  let cursor = from;
  let nested = false;

  while (cursor < doc.length) {
    closePattern.lastIndex = cursor;
    const close = closePattern.exec(doc);
    if (close === null) {
      return null;
    }

    openPattern.lastIndex = cursor;
    const open = openPattern.exec(doc);
    if (open !== null && open.index < close.index) {
      depth += 1;
      nested = true;
      cursor = open.index + open[0].length;
      continue;
    }

    depth -= 1;
    cursor = close.index + close[0].length;
    if (depth === 0) {
      return { innerEnd: close.index, closeEnd: cursor, nested };
    }
  }

  return null;
}

function scanColorSpans(doc: string): ManagedSpan[] {
  const spans: ManagedSpan[] = [];
  const pattern = new RegExp(OPEN_TAG_PATTERN.source, "gi");
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(doc)) !== null) {
    const tagName = (match[1] ?? "").toLowerCase();
    if (tagName !== "span" && tagName !== "font") {
      continue;
    }

    const openStart = match.index;
    const innerStart = openStart + match[0].length;
    const closing = findMatchingClose(doc, tagName, innerStart);
    if (closing === null) {
      continue;
    }

    const attributes = parseAttributes(match[2] ?? "", tagName);
    let fg: StoredColor | undefined;
    let bg: StoredColor | undefined;
    let unmanageable = closing.nested;

    for (const token of attributes.classes) {
      if (token.startsWith("ct-fg-")) {
        const name = token.slice("ct-fg-".length);
        if (isPresetColor(name)) {
          fg = { kind: "preset", name };
        } else if (name === "custom") {
          fg = parseCustomColor(attributes.color);
          if (fg === undefined) {
            unmanageable = true;
          }
        } else {
          unmanageable = true;
        }
      } else if (token.startsWith("ct-bg-")) {
        const name = token.slice("ct-bg-".length);
        if (isPresetColor(name)) {
          bg = { kind: "preset", name };
        } else if (name === "custom") {
          bg = parseCustomColor(attributes.backgroundColor);
          if (bg === undefined) {
            unmanageable = true;
          }
        } else {
          unmanageable = true;
        }
      }
    }

    if (fg === undefined && attributes.color !== undefined) {
      fg = { kind: "legacy", raw: attributes.color };
    }
    if (bg === undefined && attributes.backgroundColor !== undefined) {
      bg = { kind: "legacy", raw: attributes.backgroundColor };
    }

    const extras: SpanExtras = {
      classes: attributes.classes.filter(
        (token) => !token.startsWith("ct-fg-") && !token.startsWith("ct-bg-"),
      ),
      attrs: attributes.attrs,
      styles: attributes.styles,
    };

    if (fg !== undefined || bg !== undefined || unmanageable) {
      spans.push({
        openStart,
        innerStart,
        innerEnd: closing.innerEnd,
        closeEnd: closing.closeEnd,
        inner: doc.slice(innerStart, closing.innerEnd),
        fg,
        bg,
        extras,
        unmanageable,
      });
    }

    pattern.lastIndex = closing.closeEnd;
  }

  return spans;
}

interface Region {
  start: number;
  end: number;
}

interface Exclusions {
  blockMask: Uint8Array;
  displayMathMask: Uint8Array;
  displayMathRegions: Region[];
  inlineCodeRegions: Region[];
  inlineMathRegions: Region[];
}

function markMask(mask: Uint8Array, from: number, to: number): void {
  for (let p = Math.max(0, from); p < to && p < mask.length; p++) {
    mask[p] = 1;
  }
}

function buildInsideManagedMask(doc: string, spans: ManagedSpan[]): Uint8Array {
  const mask = new Uint8Array(doc.length);
  for (const span of spans) {
    if (!span.unmanageable) {
      markMask(mask, span.innerStart, span.innerEnd);
    }
  }
  return mask;
}

const FENCE_PATTERN = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE_PATTERN = /^ {0,3}(`{3,}|~{3,})\s*$/;
const FRONTMATTER_DELIMITER = /^---\s*$/;
const FRONTMATTER_CLOSER = /^(?:---|\.\.\.)\s*$/;

function buildExclusions(doc: string, insideManagedMask: Uint8Array): Exclusions {
  const blockMask = new Uint8Array(doc.length);
  const lines = splitLines(doc);

  const firstLine = lines[0];
  if (firstLine !== undefined && FRONTMATTER_DELIMITER.test(firstLine.text)) {
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line !== undefined && FRONTMATTER_CLOSER.test(line.text)) {
        markMask(blockMask, 0, line.newlineStart);
        break;
      }
    }
  }

  let lineIndex = 0;
  while (lineIndex < lines.length) {
    const line = lines[lineIndex];
    if (line === undefined) {
      break;
    }
    if (blockMask[line.start] === 1) {
      lineIndex += 1;
      continue;
    }

    const opening = FENCE_PATTERN.exec(line.text);
    if (!opening) {
      lineIndex += 1;
      continue;
    }

    const fence = opening[2] ?? "";
    const fenceChar = fence.charAt(0);
    const info = opening[3] ?? "";
    if (fenceChar === "`" && info.includes("`")) {
      lineIndex += 1;
      continue;
    }

    let closeIndex = -1;
    for (let i = lineIndex + 1; i < lines.length; i++) {
      const candidate = lines[i];
      if (candidate === undefined) {
        break;
      }
      const closing = FENCE_CLOSE_PATTERN.exec(candidate.text);
      const marker = closing?.[1] ?? "";
      if (marker.charAt(0) === fenceChar && marker.length >= fence.length) {
        closeIndex = i;
        break;
      }
    }

    const closeLine = closeIndex >= 0 ? lines[closeIndex] : undefined;
    const end = closeLine !== undefined ? closeLine.newlineStart : doc.length;
    markMask(blockMask, line.start, end);
    lineIndex = closeIndex >= 0 ? closeIndex + 1 : lines.length;
  }

  const displayMathMask = new Uint8Array(doc.length);
  const displayMathRegions: Region[] = [];

  for (let i = 0; i + 1 < doc.length; i++) {
    if (blockMask[i] === 1 || insideManagedMask[i] === 1) {
      continue;
    }
    if (doc.charAt(i) !== "$" || doc.charAt(i + 1) !== "$" || isEscapedAt(doc, i)) {
      continue;
    }

    let closing = -1;
    for (let j = i + 2; j + 1 < doc.length; j++) {
      if (blockMask[j] === 1 || insideManagedMask[j] === 1) {
        continue;
      }
      if (doc.charAt(j) === "$" && doc.charAt(j + 1) === "$" && !isEscapedAt(doc, j)) {
        closing = j;
        break;
      }
    }

    if (closing >= 0) {
      markMask(blockMask, i, closing + 2);
      markMask(displayMathMask, i, closing + 2);
      displayMathRegions.push({ start: i, end: closing + 2 });
      i = closing + 1;
    }
  }

  const inlineCodeRegions: Region[] = [];
  const inlineCodeMask = new Uint8Array(doc.length);

  for (let i = 0; i < doc.length; i++) {
    if (blockMask[i] === 1 || insideManagedMask[i] === 1) {
      continue;
    }
    if (doc.charAt(i) !== "`" || isEscapedAt(doc, i)) {
      continue;
    }

    let runEnd = i;
    while (runEnd < doc.length && doc.charAt(runEnd) === "`" && !isEscapedAt(doc, runEnd)) {
      runEnd += 1;
    }
    const runLength = runEnd - i;

    let cursor = runEnd;
    let closeEnd = -1;
    while (cursor < doc.length) {
      if (
        doc.charAt(cursor) === "`" &&
        blockMask[cursor] === 0 &&
        insideManagedMask[cursor] === 0 &&
        !isEscapedAt(doc, cursor)
      ) {
        let end = cursor;
        while (end < doc.length && doc.charAt(end) === "`" && !isEscapedAt(doc, end)) {
          end += 1;
        }
        if (end - cursor === runLength) {
          closeEnd = end;
          break;
        }
        cursor = end;
        continue;
      }
      cursor += 1;
    }

    if (closeEnd >= 0) {
      inlineCodeRegions.push({ start: i, end: closeEnd });
      markMask(inlineCodeMask, i, closeEnd);
      i = closeEnd - 1;
    } else {
      i = runEnd - 1;
    }
  }

  const inlineMathRegions: Region[] = [];
  const inlineMathMask = new Uint8Array(doc.length);

  for (let i = 0; i < doc.length; i++) {
    if (blockMask[i] === 1 || inlineCodeMask[i] === 1 || insideManagedMask[i] === 1) {
      continue;
    }
    if (doc.charAt(i) !== "$" || isEscapedAt(doc, i)) {
      continue;
    }
    if (doc.charAt(i + 1) === "$") {
      i += 1;
      continue;
    }

    const next = doc.charAt(i + 1);
    if (next === "" || /\s/.test(next)) {
      continue;
    }

    let closing = -1;
    for (let j = i + 1; j < doc.length && doc.charAt(j) !== "\n"; j++) {
      if (doc.charAt(j) !== "$" || isEscapedAt(doc, j)) {
        continue;
      }
      if (blockMask[j] === 1 || inlineCodeMask[j] === 1 || insideManagedMask[j] === 1) {
        continue;
      }
      const previous = doc.charAt(j - 1);
      const following = doc.charAt(j + 1);
      if (previous === "" || /\s/.test(previous)) {
        continue;
      }
      if (following !== "" && /\d/.test(following)) {
        continue;
      }
      if (following === "$") {
        continue;
      }
      closing = j;
      break;
    }

    if (closing >= 0) {
      inlineMathRegions.push({ start: i, end: closing + 1 });
      markMask(inlineMathMask, i, closing + 1);
      i = closing;
    }
  }

  return {
    blockMask,
    displayMathMask,
    displayMathRegions,
    inlineCodeRegions,
    inlineMathRegions,
  };
}

function overlapsSelection(region: Region, selection: EditorSelection): boolean {
  return region.start < selection.to && region.end > selection.from;
}

function selectionIsExcluded(selection: EditorSelection, exclusions: Exclusions): boolean {
  for (let p = selection.from; p < selection.to; p++) {
    if (exclusions.blockMask[p] === 1 && exclusions.displayMathMask[p] === 0) {
      return true;
    }
  }

  for (const region of exclusions.displayMathRegions) {
    const fullyInside = selection.from >= region.start && selection.to <= region.end;
    const overlaps = region.start < selection.to && region.end > selection.from;
    const fullyContains = selection.from <= region.start && selection.to >= region.end;
    if (fullyInside || (overlaps && !fullyContains)) {
      return true;
    }
  }

  return (
    exclusions.inlineCodeRegions.some(
      (region) => selection.from >= region.start && selection.to <= region.end,
    ) ||
    exclusions.inlineMathRegions.some(
      (region) => selection.from >= region.start && selection.to <= region.end,
    )
  );
}

function hasWikilinkInSelection(
  doc: string,
  selection: EditorSelection,
  insideManagedMask: Uint8Array,
): boolean {
  // 单次前向扫描：先记住出现过的 "[["，再遇到任意 "]]" 即命中。
  // 避免旧实现「每个 [[ 都向后扫到选区末尾」在大量未闭合双链时退化为 O(n²)。
  let pendingOpen = false;

  for (let i = selection.from; i + 1 < selection.to; i++) {
    if (insideManagedMask[i] === 1) {
      continue;
    }
    if (doc.charAt(i) === "[" && doc.charAt(i + 1) === "[" && !isEscapedAt(doc, i)) {
      pendingOpen = true;
      i += 1;
      continue;
    }
    if (pendingOpen && doc.charAt(i) === "]" && doc.charAt(i + 1) === "]" && !isEscapedAt(doc, i)) {
      return true;
    }
  }
  return false;
}

function computeNotices(
  doc: string,
  selection: EditorSelection,
  exclusions: Exclusions,
  insideManagedMask: Uint8Array,
): NoticeKind[] {
  const notices: NoticeKind[] = [];

  if (
    exclusions.inlineMathRegions.some((region) => overlapsSelection(region, selection)) ||
    exclusions.displayMathRegions.some((region) => overlapsSelection(region, selection))
  ) {
    notices.push("math");
  }
  if (hasWikilinkInSelection(doc, selection, insideManagedMask)) {
    notices.push("wikilink");
  }
  if (exclusions.inlineCodeRegions.some((region) => overlapsSelection(region, selection))) {
    notices.push("inline-code");
  }

  return notices;
}

function buildMarkupMask(doc: string, spans: ManagedSpan[]): Uint8Array {
  const mask = new Uint8Array(doc.length);
  for (const span of spans) {
    markMask(mask, span.openStart, span.innerStart);
    markMask(mask, span.innerEnd, span.closeEnd);
  }
  return mask;
}

interface DocumentAnalysis {
  spans: ManagedSpan[];
  structure: DocumentStructure;
  exclusions: Exclusions;
  insideManagedMask: Uint8Array;
  markupMask: Uint8Array;
}

function analyzeDocument(doc: string): DocumentAnalysis {
  const spans = scanColorSpans(doc);
  const insideManagedMask = buildInsideManagedMask(doc, spans);
  return {
    spans,
    structure: buildStructure(doc),
    exclusions: buildExclusions(doc, insideManagedMask),
    insideManagedMask,
    markupMask: buildMarkupMask(doc, spans),
  };
}

export function isSelectionColorable(doc: string, selection: EditorSelection): boolean {
  if (!isSelectionValid(doc, selection)) {
    return false;
  }

  const analysis = analyzeDocument(doc);
  if (selectionIsExcluded(selection, analysis.exclusions)) {
    return false;
  }

  const blockedBySpan = analysis.spans.some(
    (span) =>
      span.openStart < selection.to &&
      span.closeEnd > selection.from &&
      (span.unmanageable || span.inner.includes("<span")),
  );
  if (blockedBySpan) {
    return false;
  }

  for (let p = selection.from; p < selection.to; p++) {
    if (analysis.markupMask[p] === 1 || analysis.structure.protectedMask[p] === 1) {
      continue;
    }
    const char = doc.charAt(p);
    if (char !== "\n" && char !== "\r") {
      return true;
    }
  }

  return false;
}

function buildOpenTag(
  fg: StoredColor | undefined,
  bg: StoredColor | undefined,
  extras: SpanExtras | undefined,
): string {
  const classes: string[] = extras === undefined ? [] : [...extras.classes];
  const styles: string[] = [];
  const attrs: string[] = extras === undefined ? [] : [...extras.attrs];

  if (fg !== undefined) {
    if (fg.kind === "preset") {
      classes.push(`ct-fg-${fg.name}`);
      styles.push(`color:${PRESET_PALETTE[fg.name].text.light}`);
    } else if (fg.kind === "custom") {
      classes.push("ct-fg-custom");
      styles.push(`color:${fg.hex}`);
    } else {
      styles.push(`color:${fg.raw}`);
    }
  }
  if (bg !== undefined) {
    if (bg.kind === "preset") {
      classes.push(`ct-bg-${bg.name}`);
      styles.push(`background-color:${PRESET_PALETTE[bg.name].background.light}`);
    } else if (bg.kind === "custom") {
      classes.push("ct-bg-custom");
      styles.push(`background-color:${bg.hex}`);
    } else {
      styles.push(`background-color:${bg.raw}`);
    }
  }
  if (extras !== undefined) {
    styles.push(...extras.styles);
  }

  const parts: string[] = [];
  if (classes.length > 0) {
    parts.push(`class="${classes.join(" ")}"`);
  }
  parts.push(...attrs);
  if (styles.length > 0) {
    parts.push(`style="${styles.join(";")}"`);
  }

  return parts.length > 0 ? `<span ${parts.join(" ")}>` : "";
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

interface EmphasisAction {
  skip: number;
  open?: string;
  close?: string;
}

function emphasisTags(length: number): { open: string; close: string } | null {
  if (length === 1) {
    return { open: "<i>", close: "</i>" };
  }
  if (length === 2) {
    return { open: "<b>", close: "</b>" };
  }
  if (length === 3) {
    return { open: "<b><i>", close: "</i></b>" };
  }
  return null;
}

function computeEmphasisActions(
  doc: string,
  selection: EditorSelection,
  isConvertible: (position: number) => boolean,
  isUniformRange: (from: number, to: number) => boolean,
): Map<number, EmphasisAction> {
  const actions = new Map<number, EmphasisAction>();
  const stack: { position: number; length: number }[] = [];
  let i = selection.from;

  while (i < selection.to) {
    if (doc.charAt(i) !== "*" || isEscapedAt(doc, i) || !isConvertible(i)) {
      i += 1;
      continue;
    }

    let runStart = i;
    while (
      runStart > 0 &&
      doc.charAt(runStart - 1) === "*" &&
      !isEscapedAt(doc, runStart - 1)
    ) {
      runStart -= 1;
    }

    let runEnd = i + 1;
    while (runEnd < doc.length && doc.charAt(runEnd) === "*" && !isEscapedAt(doc, runEnd)) {
      runEnd += 1;
    }

    if (runStart < selection.from || runEnd > selection.to || !isConvertible(runStart)) {
      i = runEnd;
      continue;
    }

    const runLength = runEnd - runStart;
    const tags = emphasisTags(runLength);
    if (tags === null) {
      i = runEnd;
      continue;
    }

    const before = runStart > 0 ? doc.charAt(runStart - 1) : "";
    const after = runEnd < doc.length ? doc.charAt(runEnd) : "";
    const canOpen = after !== "" && !/\s/.test(after);
    const canClose = before !== "" && !/\s/.test(before);

    if (canClose && stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top !== undefined && top.length === runLength) {
        if (isUniformRange(top.position, runEnd)) {
          stack.pop();
          actions.set(top.position, { skip: runLength, open: tags.open });
          actions.set(runStart, { skip: runLength, close: tags.close });
        }
        i = runEnd;
        continue;
      }
    }

    if (canOpen) {
      stack.push({ position: runStart, length: runLength });
    }

    i = runEnd;
  }

  return actions;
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

  const analysis = analyzeDocument(doc);
  const { spans, structure, exclusions, insideManagedMask, markupMask } = analysis;

  if (selectionIsExcluded(selection, exclusions)) {
    return null;
  }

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

  const fgAt = new Array<StoredColor | undefined>(doc.length).fill(undefined);
  const bgAt = new Array<StoredColor | undefined>(doc.length).fill(undefined);
  const extrasAt = new Array<SpanExtras | undefined>(doc.length).fill(undefined);

  for (const span of affected) {
    for (let p = span.innerStart; p < span.innerEnd && p < doc.length; p++) {
      fgAt[p] = span.fg;
      bgAt[p] = span.bg;
      extrasAt[p] = span.extras;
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

  const isUniformRange = (from: number, to: number): boolean => {
    const key = `${colorKey(fgAt[from])}|${colorKey(bgAt[from])}|${extrasKey(extrasAt[from])}`;
    for (let p = from; p < to; p++) {
      if (markupMask[p] === 1 || structure.protectedMask[p] === 1) {
        return false;
      }
      if ((doc.charAt(p) === "\n" || doc.charAt(p) === "\r") && structure.joinableNewlineMask[p] !== 1) {
        return false;
      }
      if (
        `${colorKey(fgAt[p])}|${colorKey(bgAt[p])}|${extrasKey(extrasAt[p])}` !== key
      ) {
        return false;
      }
    }
    return true;
  };

  const emphasisActions = computeEmphasisActions(
    doc,
    selection,
    (position) =>
      position >= selection.from &&
      position < selection.to &&
      markupMask[position] === 0 &&
      structure.protectedMask[position] === 0 &&
      (fgAt[position] !== undefined || bgAt[position] !== undefined),
    isUniformRange,
  );

  const parts: string[] = [];
  let hasOpenSpan = false;
  let openKey: string | undefined;

  const closeSpan = (): void => {
    if (hasOpenSpan) {
      parts.push("</span>");
      hasOpenSpan = false;
    }
    openKey = undefined;
  };

  const ensureSpan = (
    fg: StoredColor | undefined,
    bg: StoredColor | undefined,
    extras: SpanExtras | undefined,
  ): void => {
    const key = `${colorKey(fg)}|${colorKey(bg)}|${extrasKey(extras)}`;
    if (hasOpenSpan && key === openKey) {
      return;
    }
    closeSpan();
    const openTag = buildOpenTag(fg, bg, extras);
    if (openTag !== "") {
      parts.push(openTag);
      hasOpenSpan = true;
      openKey = key;
    }
  };

  let cursor = replaceFrom;
  while (cursor < replaceTo) {
    if (markupMask[cursor] === 1) {
      cursor += 1;
      continue;
    }

    const char = doc.charAt(cursor);

    if (structure.protectedMask[cursor] === 1) {
      closeSpan();
      parts.push(char);
      cursor += 1;
      continue;
    }

    if (char === "\n" || char === "\r") {
      if (structure.joinableNewlineMask[cursor] === 1) {
        ensureSpan(fgAt[cursor], bgAt[cursor], extrasAt[cursor]);
        parts.push(char);
      } else {
        closeSpan();
        parts.push(char);
      }
      cursor += 1;
      continue;
    }

    const emphasis = emphasisActions.get(cursor);
    if (emphasis !== undefined) {
      ensureSpan(fgAt[cursor], bgAt[cursor], extrasAt[cursor]);
      if (emphasis.close !== undefined) {
        parts.push(emphasis.close);
      }
      if (emphasis.open !== undefined) {
        parts.push(emphasis.open);
      }
      cursor += emphasis.skip;
      continue;
    }

    if (insideManagedMask[cursor] === 1 && char === "<") {
      const inlineTag = INLINE_HTML_TAG.exec(doc.slice(cursor, replaceTo));
      if (inlineTag !== null) {
        closeSpan();
        parts.push(inlineTag[0]);
        cursor += inlineTag[0].length;
        continue;
      }
    }

    const fg = fgAt[cursor];
    const bg = bgAt[cursor];
    ensureSpan(fg, bg, extrasAt[cursor]);

    const needsEscape =
      isSelected(cursor) &&
      insideManagedMask[cursor] === 0 &&
      (fg !== undefined || bg !== undefined);

    parts.push(needsEscape ? escapeHtml(char) : char);
    cursor += 1;
  }

  closeSpan();

  const text = parts.join("");
  const notices =
    action.kind === "set"
      ? computeNotices(doc, selection, exclusions, insideManagedMask)
      : [];

  return {
    doc: doc.slice(0, replaceFrom) + text + doc.slice(replaceTo),
    replace: { from: replaceFrom, to: replaceTo, text },
    selection: { from: replaceFrom, to: replaceFrom + text.length },
    notices,
  };
}
