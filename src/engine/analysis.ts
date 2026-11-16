import { buildExclusions, type Exclusions } from "./exclusions";
import {
  buildNativeInnerMask,
  buildNativeMarkupMask,
  scanNativeHighlights,
  type NativeHighlight,
} from "./nativeScanner";
import {
  buildInsideManagedMask,
  buildMarkupMask,
  scanColorSpans,
  type ManagedSpan,
} from "./spanScanner";
import { buildStructure, type DocumentStructure } from "./structure";

export interface DocumentAnalysis {
  spans: ManagedSpan[];
  natives: NativeHighlight[];
  structure: DocumentStructure;
  exclusions: Exclusions;
  insideManagedMask: Uint8Array;
  /** 已有颜色内容（span 内层或原生高亮内层），用于避免重复转义。 */
  insideColoredMask: Uint8Array;
  /** 所有颜色标记：span 标签与原生 `==` / emoji。 */
  markupMask: Uint8Array;
}

function mergeMasks(left: Uint8Array, right: Uint8Array): Uint8Array {
  const merged = new Uint8Array(left.length);
  for (let position = 0; position < left.length; position++) {
    merged[position] = left[position] === 1 || right[position] === 1 ? 1 : 0;
  }
  return merged;
}

export function analyzeDocument(doc: string): DocumentAnalysis {
  const spans = scanColorSpans(doc);
  const insideManagedMask = buildInsideManagedMask(doc, spans);
  const spanMarkupMask = buildMarkupMask(doc, spans);
  const structure = buildStructure(doc);
  const exclusions = buildExclusions(doc, insideManagedMask);
  const natives = scanNativeHighlights(doc, {
    exclusions,
    insideManagedMask,
    spanMarkupMask,
    joinableNewlineMask: structure.joinableNewlineMask,
  });

  return {
    spans,
    natives,
    structure,
    exclusions,
    insideManagedMask,
    insideColoredMask: mergeMasks(insideManagedMask, buildNativeInnerMask(doc, natives)),
    markupMask: mergeMasks(spanMarkupMask, buildNativeMarkupMask(doc, natives)),
  };
}

export function rangeOverlaps(
  range: { openStart: number; closeEnd: number },
  from: number,
  to: number,
): boolean {
  return range.openStart < to && range.closeEnd > from;
}
