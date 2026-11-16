import {
  parseNativeEmoji,
  type NativeHighlightColor,
} from "../nativeHighlight";
import { markMask } from "./spanScanner";
import type { Exclusions } from "./exclusions";

export interface NativeHighlight {
  openStart: number;
  innerStart: number;
  innerEnd: number;
  closeEnd: number;
  inner: string;
  color: NativeHighlightColor;
  marker: string;
  unmanageable: boolean;
}

export interface NativeScanContext {
  exclusions: Exclusions;
  insideManagedMask: Uint8Array;
  spanMarkupMask: Uint8Array;
  joinableNewlineMask: Uint8Array;
}

const RAW_HTML_TAG = /<(\/?)(span|font)\b[^>]*>/gi;

/**
 * 标记所有 span / font HTML 元素（包含标签与内部文本）。
 * Markdown 不会解析 HTML 元素内部的 `==`，因此原生高亮扫描必须跳过它们。
 */
export function buildRawHtmlMask(doc: string): Uint8Array {
  const mask = new Uint8Array(doc.length);
  const stack: { name: string; start: number }[] = [];
  const pattern = new RegExp(RAW_HTML_TAG.source, "gi");
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(doc)) !== null) {
    const isClosing = match[1] === "/";
    const name = (match[2] ?? "").toLowerCase();
    const start = match.index;
    const end = pattern.lastIndex;

    markMask(mask, start, end);

    if (!isClosing) {
      stack.push({ name, start });
      continue;
    }

    for (let index = stack.length - 1; index >= 0; index--) {
      const open = stack[index];
      if (open !== undefined && open.name === name) {
        markMask(mask, open.start, end);
        stack.length = index;
        break;
      }
    }
  }

  return mask;
}

function buildExcludedMask(doc: string, context: NativeScanContext): Uint8Array {
  const mask = new Uint8Array(doc.length);

  for (let position = 0; position < doc.length; position++) {
    if (context.exclusions.blockMask[position] === 1) {
      mask[position] = 1;
    }
  }

  for (const region of context.exclusions.inlineCodeRegions) {
    markMask(mask, region.start, region.end);
  }
  for (const region of context.exclusions.inlineMathRegions) {
    markMask(mask, region.start, region.end);
  }
  for (let position = 0; position < doc.length; position++) {
    if (
      context.insideManagedMask[position] === 1 ||
      context.spanMarkupMask[position] === 1
    ) {
      mask[position] = 1;
    }
  }

  const rawHtmlMask = buildRawHtmlMask(doc);
  for (let position = 0; position < doc.length; position++) {
    if (rawHtmlMask[position] === 1) {
      mask[position] = 1;
    }
  }

  return mask;
}

/**
 * 预计算每个位置是否被反斜杠转义，避免扫描时反复向前数反斜杠。
 */
function buildEscapeMask(doc: string): Uint8Array {
  const escaped = new Uint8Array(doc.length);
  let backslashes = 0;

  for (let index = 0; index < doc.length; index++) {
    escaped[index] = backslashes % 2 === 1 ? 1 : 0;
    backslashes = doc.charAt(index) === "\\" ? backslashes + 1 : 0;
  }

  return escaped;
}

function isCloseCandidate(
  doc: string,
  excluded: Uint8Array,
  escaped: Uint8Array,
  index: number,
): boolean {
  if (index + 1 >= doc.length) {
    return false;
  }
  if (doc.charAt(index) !== "=" || doc.charAt(index + 1) !== "=") {
    return false;
  }
  if (
    escaped[index] === 1 ||
    excluded[index] === 1 ||
    excluded[index + 1] === 1
  ) {
    return false;
  }
  const previous = doc.charAt(index - 1);
  return previous !== "" && !/\s/.test(previous);
}

/**
 * nextClose[i] 为从 i 开始最近的合法闭合 `==` 位置；没有时为文档长度。
 */
function buildNextClose(
  doc: string,
  excluded: Uint8Array,
  escaped: Uint8Array,
): Uint32Array {
  const length = doc.length;
  const nextClose = new Uint32Array(length + 1);
  nextClose[length] = length;

  for (let index = length - 1; index >= 0; index--) {
    nextClose[index] = isCloseCandidate(doc, excluded, escaped, index)
      ? index
      : (nextClose[index + 1] ?? length);
  }

  return nextClose;
}

/**
 * nextBoundary[i] 为从 i 开始第一个不可跨行的换行位置；没有时为文档长度。
 */
function buildNextBoundary(doc: string, joinableNewlineMask: Uint8Array): Uint32Array {
  const length = doc.length;
  const nextBoundary = new Uint32Array(length + 1);
  nextBoundary[length] = length;

  for (let index = length - 1; index >= 0; index--) {
    const char = doc.charAt(index);
    const isBoundary =
      (char === "\n" || char === "\r") && joinableNewlineMask[index] !== 1;
    nextBoundary[index] = isBoundary
      ? index
      : (nextBoundary[index + 1] ?? length);
  }

  return nextBoundary;
}

export function scanNativeHighlights(
  doc: string,
  context: NativeScanContext,
): NativeHighlight[] {
  const excluded = buildExcludedMask(doc, context);
  const escaped = buildEscapeMask(doc);
  const nextClose = buildNextClose(doc, excluded, escaped);
  const nextBoundary = buildNextBoundary(doc, context.joinableNewlineMask);
  const highlights: NativeHighlight[] = [];
  const length = doc.length;
  let index = 0;

  while (index + 1 < length) {
    if (excluded[index] === 1) {
      index += 1;
      continue;
    }
    if (
      doc.charAt(index) !== "=" ||
      doc.charAt(index + 1) !== "=" ||
      escaped[index] === 1 ||
      excluded[index + 1] === 1
    ) {
      index += 1;
      continue;
    }

    const openStart = index;
    let cursor = index + 2;
    let marker = "";
    let color: NativeHighlightColor = "default";

    const emoji = parseNativeEmoji(doc.slice(cursor, cursor + 2));
    if (emoji !== null) {
      color = emoji.name;
      marker = doc.slice(cursor, cursor + emoji.length);
      cursor += emoji.length;
    }

    const first = doc.charAt(cursor);
    if (first === "" || first === ">" || /\s/.test(first)) {
      index += 2;
      continue;
    }

    const closeStart = nextClose[cursor] ?? length;
    if (
      closeStart <= cursor ||
      closeStart >= (nextBoundary[cursor] ?? length)
    ) {
      index += 2;
      continue;
    }

    const inner = doc.slice(cursor, closeStart);
    highlights.push({
      openStart,
      innerStart: cursor,
      innerEnd: closeStart,
      closeEnd: closeStart + 2,
      inner,
      color,
      marker,
      unmanageable: /<\/?(?:span|font)\b/i.test(inner),
    });
    index = closeStart + 2;
  }

  return highlights;
}

export function buildNativeMarkupMask(
  doc: string,
  highlights: NativeHighlight[],
): Uint8Array {
  const mask = new Uint8Array(doc.length);
  for (const highlight of highlights) {
    markMask(mask, highlight.openStart, highlight.innerStart);
    markMask(mask, highlight.innerEnd, highlight.closeEnd);
  }
  return mask;
}

export function buildNativeInnerMask(
  doc: string,
  highlights: NativeHighlight[],
): Uint8Array {
  const mask = new Uint8Array(doc.length);
  for (const highlight of highlights) {
    markMask(mask, highlight.innerStart, highlight.innerEnd);
  }
  return mask;
}
