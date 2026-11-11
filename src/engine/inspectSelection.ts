import { normalizeHex } from "../hex";
import type { PresetColor } from "../palette";
import { scanColorSpans, type ManagedSpan, type StoredColor } from "./spanScanner";
import type { EditorSelection } from "./types";

export type InspectedColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string }
  | { kind: "legacy"; raw: string }
  | { kind: "none" }
  | { kind: "unknown" };

export interface SelectionInspection {
  text: InspectedColor;
  background: InspectedColor;
}

type SpanColor = InspectedColor;

interface Range {
  from: number;
  to: number;
}

function toSpanColor(value: StoredColor): SpanColor {
  if (value.kind === "preset" || value.kind === "custom") {
    return value;
  }
  const hex = normalizeHex(value.raw);
  return hex === null ? { kind: "legacy", raw: value.raw } : { kind: "custom", hex };
}

function readSpanColor(span: ManagedSpan, target: "text" | "background"): SpanColor {
  if (target === "text") {
    if (span.fg !== undefined) {
      return toSpanColor(span.fg);
    }
    return span.fgUnmanageable ? { kind: "unknown" } : { kind: "none" };
  }
  if (span.bg !== undefined) {
    return toSpanColor(span.bg);
  }
  return span.bgUnmanageable ? { kind: "unknown" } : { kind: "none" };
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

function splitAtBoundaries(segment: Range, spans: ManagedSpan[]): Range[] {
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
  if (left.kind === "legacy" && right.kind === "legacy") {
    return left.raw === right.raw;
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
  // 混合状态对外统一视为未知，避免菜单把不一致的选区显示成某个颜色。
  if (!pieces.every((piece) => sameColor(piece, first))) {
    return { kind: "unknown" };
  }
  return first;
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

  const spans = scanColorSpans(doc).filter(
    (span) => span.openStart < selection.to && span.closeEnd > selection.from,
  );
  if (spans.some((span) => span.nested || span.inner.includes("<span"))) {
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
  const pieces: Array<ManagedSpan | "text" | "unknown"> = [];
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
    pieces.map((piece) => {
      if (piece === "text") {
        return { kind: "none" };
      }
      if (piece === "unknown") {
        return { kind: "unknown" };
      }
      return readSpanColor(piece, target);
    });

  return {
    text: summarize(collect("text")),
    background: summarize(collect("background")),
  };
}
