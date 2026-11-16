import {
  parseNativeEmoji,
  type NativeHighlightColor,
} from "../nativeHighlight";
import { markMask } from "./spanScanner";
import type { Exclusions } from "./exclusions";
import { isEscapedAt } from "./structure";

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

export function scanNativeHighlights(
  doc: string,
  context: NativeScanContext,
): NativeHighlight[] {
  const excluded = buildExcludedMask(doc, context);
  const highlights: NativeHighlight[] = [];
  let index = 0;

  while (index + 1 < doc.length) {
    if (excluded[index] === 1) {
      index += 1;
      continue;
    }
    if (
      doc.charAt(index) !== "=" ||
      doc.charAt(index + 1) !== "=" ||
      isEscapedAt(doc, index)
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

    let closeStart = -1;
    let scan = cursor;
    while (scan + 1 < doc.length) {
      const char = doc.charAt(scan);

      if (char === "\n" || char === "\r") {
        if (context.joinableNewlineMask[scan] !== 1) {
          break;
        }
        scan += 1;
        continue;
      }

      if (excluded[scan] === 1 || excluded[scan + 1] === 1) {
        scan += 1;
        continue;
      }

      if (
        doc.charAt(scan) === "=" &&
        doc.charAt(scan + 1) === "=" &&
        !isEscapedAt(doc, scan)
      ) {
        const previous = doc.charAt(scan - 1);
        if (previous !== "" && !/\s/.test(previous)) {
          closeStart = scan;
          break;
        }
      }

      scan += 1;
    }

    if (closeStart < 0 || closeStart <= cursor) {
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
