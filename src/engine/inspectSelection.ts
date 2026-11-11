import { normalizeHex } from "../hex";
import { isPresetColor, type PresetColor } from "../palette";
import type { EditorSelection } from "./types";

export type InspectedColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string }
  | { kind: "none" }
  | { kind: "mixed" }
  | { kind: "unknown" };

export interface SelectionInspection {
  text: InspectedColor;
  background: InspectedColor;
}

type SpanColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string }
  | { kind: "none" }
  | { kind: "unknown" };

interface InspectSpan {
  openStart: number;
  innerStart: number;
  innerEnd: number;
  closeEnd: number;
  inner: string;
  text: SpanColor;
  background: SpanColor;
}

interface Range {
  from: number;
  to: number;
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

function parseColor(
  styleAttribute: string,
  property: string,
): { kind: "custom"; hex: string } | { kind: "unknown" } {
  const value = readStyleValue(styleAttribute, property);
  const hex = value === undefined ? null : normalizeHex(value);
  return hex === null ? { kind: "unknown" } : { kind: "custom", hex };
}

function parseSpan(match: RegExpExecArray): InspectSpan | null {
  const classAttribute = match[1] ?? "";
  const styleAttribute = match[2] ?? "";
  const inner = match[3] ?? "";
  const openStart = match.index;
  const openTagLength = match[0].indexOf(">") + 1;
  const innerStart = openStart + openTagLength;

  let text: SpanColor | undefined;
  let background: SpanColor | undefined;

  for (const token of classAttribute.split(/\s+/)) {
    if (token.startsWith("ct-fg-")) {
      const name = token.slice("ct-fg-".length);
      text = isPresetColor(name)
        ? { kind: "preset", name }
        : name === "custom"
          ? parseColor(styleAttribute, "color")
          : { kind: "unknown" };
    } else if (token.startsWith("ct-bg-")) {
      const name = token.slice("ct-bg-".length);
      background = isPresetColor(name)
        ? { kind: "preset", name }
        : name === "custom"
          ? parseColor(styleAttribute, "background-color")
          : { kind: "unknown" };
    }
  }

  if (text === undefined && background === undefined) {
    return null;
  }

  return {
    openStart,
    innerStart,
    innerEnd: innerStart + inner.length,
    closeEnd: openStart + match[0].length,
    inner,
    text: text ?? { kind: "none" },
    background: background ?? { kind: "none" },
  };
}

function scanSpans(doc: string): InspectSpan[] {
  const spans: InspectSpan[] = [];
  const pattern = new RegExp(MANAGED_SPAN_PATTERN.source, "g");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(doc)) !== null) {
    const span = parseSpan(match);
    if (span !== null) {
      spans.push(span);
    }
  }
  return spans;
}

function subtractRanges(start: number, end: number, removals: Range[]): Range[] {
  const clipped = removals
    .map((range) => ({
      from: Math.max(range.from, start),
      to: Math.min(range.to, end),
    }))
    .filter((range) => range.from < range.to)
    .sort((left, right) => left.from - right.from);

  const segments: Range[] = [];
  let cursor = start;
  for (const range of clipped) {
    if (range.from > cursor) {
      segments.push({ from: cursor, to: range.from });
    }
    cursor = Math.max(cursor, range.to);
  }
  if (cursor < end) {
    segments.push({ from: cursor, to: end });
  }
  return segments;
}

function splitAtBoundaries(segment: Range, spans: InspectSpan[]): Range[] {
  const points = [segment.from, segment.to];
  for (const span of spans) {
    for (const point of [span.innerStart, span.innerEnd]) {
      if (point > segment.from && point < segment.to) {
        points.push(point);
      }
    }
  }

  const sorted = [...new Set(points)].sort((left, right) => left - right);
  const pieces: Range[] = [];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const from = sorted[index];
    const to = sorted[index + 1];
    if (from !== undefined && to !== undefined && from < to) {
      pieces.push({ from, to });
    }
  }
  return pieces;
}

function spanColorAt(span: InspectSpan, target: "text" | "background"): SpanColor {
  return target === "text" ? span.text : span.background;
}

function sameColor(left: SpanColor, right: SpanColor): boolean {
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === "preset" && right.kind === "preset") {
    return left.name === right.name;
  }
  if (left.kind === "custom" && right.kind === "custom") {
    return left.hex === right.hex;
  }
  return true;
}

function summarize(pieces: SpanColor[]): InspectedColor {
  const first = pieces[0];
  if (first === undefined) {
    return { kind: "none" };
  }
  if (pieces.some((piece) => piece.kind === "unknown")) {
    return { kind: "unknown" };
  }

  const allSame = pieces.every((piece) => sameColor(piece, first));
  if (first.kind === "none") {
    return allSame ? { kind: "none" } : { kind: "mixed" };
  }
  if (first.kind === "unknown") {
    return { kind: "unknown" };
  }
  return allSame ? first : { kind: "mixed" };
}

export function inspectSelection(
  doc: string,
  selection: EditorSelection,
): SelectionInspection {
  const unknown: SelectionInspection = {
    text: { kind: "unknown" },
    background: { kind: "unknown" },
  };
  if (
    !Number.isInteger(selection.from) ||
    !Number.isInteger(selection.to) ||
    selection.from < 0 ||
    selection.to > doc.length ||
    selection.from > selection.to
  ) {
    return unknown;
  }

  if (selection.from === selection.to) {
    return { text: { kind: "none" }, background: { kind: "none" } };
  }

  const spans = scanSpans(doc).filter(
    (span) => span.openStart < selection.to && span.closeEnd > selection.from,
  );
  if (spans.some((span) => span.inner.includes("<span"))) {
    return unknown;
  }

  const markupRanges: Range[] = [];
  for (const span of spans) {
    markupRanges.push(
      { from: span.openStart, to: span.innerStart },
      { from: span.innerEnd, to: span.closeEnd },
    );
  }

  const contentSegments = subtractRanges(selection.from, selection.to, markupRanges);
  const pieces: Array<InspectSpan | "text" | "unknown"> = [];
  for (const segment of contentSegments) {
    for (const piece of splitAtBoundaries(segment, spans)) {
      const covering = spans.filter(
        (span) => span.innerStart <= piece.from && span.innerEnd >= piece.to,
      );
      if (covering.length === 0) {
        pieces.push("text");
      } else if (covering.length > 1) {
        pieces.push("unknown");
      } else {
        const span = covering[0];
        if (span !== undefined) {
          pieces.push(span);
        }
      }
    }
  }

  const collect = (target: "text" | "background"): SpanColor[] =>
    pieces.map((piece) =>
      piece === "text"
        ? { kind: "none" }
        : piece === "unknown"
          ? { kind: "unknown" }
          : spanColorAt(piece, target),
    );

  return {
    text: summarize(collect("text")),
    background: summarize(collect("background")),
  };
}
