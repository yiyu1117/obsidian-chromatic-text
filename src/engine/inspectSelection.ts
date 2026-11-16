import { normalizeHex } from "../hex";
import type { NativeHighlightColor } from "../nativeHighlight";
import type { PresetColor } from "../palette";
import { analyzeDocument, rangeOverlaps } from "./analysis";
import type { NativeHighlight } from "./nativeScanner";
import type { ManagedSpan, StoredColor } from "./spanScanner";
import type { EditorSelection } from "./types";

export type InspectedColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string }
  | { kind: "native"; name: NativeHighlightColor }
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

type ColorPiece =
  | { kind: "text" }
  | { kind: "unknown" }
  | { kind: "span"; span: ManagedSpan }
  | { kind: "native"; native: NativeHighlight };

interface Coverage {
  from: number;
  to: number;
  piece: Exclude<ColorPiece, { kind: "text" } | { kind: "unknown" }>;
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

function splitAtBoundaries(segment: Range, boundaries: number[]): Range[] {
  const points = [segment.from, segment.to];
  for (const boundary of boundaries) {
    if (boundary > segment.from && boundary < segment.to) {
      points.push(boundary);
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

function semanticsOf(color: SpanColor): string {
  if (color.kind === "preset" || color.kind === "native") {
    return `name:${color.name}`;
  }
  if (color.kind === "custom") {
    return `custom:${color.hex}`;
  }
  if (color.kind === "legacy") {
    return `legacy:${color.raw}`;
  }
  return color.kind;
}

function summarize(pieces: SpanColor[]): InspectedColor {
  const first = pieces[0];
  if (first === undefined) {
    return { kind: "none" };
  }
  if (pieces.some((piece) => piece.kind === "unknown")) {
    return { kind: "unknown" };
  }
  // 同一语义色（例如原生红与 span 红）视为同色；不同颜色混合返回未知。
  const firstSemantics = semanticsOf(first);
  if (!pieces.every((piece) => semanticsOf(piece) === firstSemantics)) {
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

  const analysis = analyzeDocument(doc);
  const spans = analysis.spans.filter((span) =>
    rangeOverlaps(span, selection.from, selection.to),
  );
  const natives = analysis.natives.filter((native) =>
    rangeOverlaps(native, selection.from, selection.to),
  );

  if (
    spans.some((span) => span.nested || span.inner.includes("<span")) ||
    natives.some((native) => native.unmanageable)
  ) {
    return unknown;
  }

  const markupRanges: Range[] = [];
  const boundaries: number[] = [];
  for (const span of spans) {
    markupRanges.push(
      { from: span.openStart, to: span.innerStart },
      { from: span.innerEnd, to: span.closeEnd },
    );
    boundaries.push(span.innerStart, span.innerEnd);
  }
  for (const native of natives) {
    markupRanges.push(
      { from: native.openStart, to: native.innerStart },
      { from: native.innerEnd, to: native.closeEnd },
    );
    boundaries.push(native.innerStart, native.innerEnd);
  }

  const coverages: Coverage[] = [];
  for (const span of spans) {
    coverages.push({ from: span.innerStart, to: span.innerEnd, piece: { kind: "span", span } });
  }
  for (const native of natives) {
    coverages.push({
      from: native.innerStart,
      to: native.innerEnd,
      piece: { kind: "native", native },
    });
  }

  const contentSegments = subtractRanges(selection.from, selection.to, markupRanges);
  const pieces: ColorPiece[] = [];
  for (const segment of contentSegments) {
    for (const pieceRange of splitAtBoundaries(segment, boundaries)) {
      const covering = coverages.filter(
        (coverage) =>
          coverage.from <= pieceRange.from && coverage.to >= pieceRange.to,
      );
      if (covering.length === 0) {
        pieces.push({ kind: "text" });
      } else if (covering.length > 1) {
        pieces.push({ kind: "unknown" });
      } else {
        const coverage = covering[0];
        if (coverage !== undefined) {
          pieces.push(coverage.piece);
        }
      }
    }
  }

  const collect = (target: "text" | "background"): SpanColor[] =>
    pieces.map((piece) => {
      if (piece.kind === "text") {
        return { kind: "none" };
      }
      if (piece.kind === "unknown") {
        return { kind: "unknown" };
      }
      if (piece.kind === "native") {
        return target === "background"
          ? { kind: "native", name: piece.native.color }
          : { kind: "none" };
      }
      return readSpanColor(piece.span, target);
    });

  return {
    text: summarize(collect("text")),
    background: summarize(collect("background")),
  };
}
