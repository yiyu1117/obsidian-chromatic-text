import { isEscapedAt, isSetextUnderline, isThematicBreak, splitLines } from "./structure";
import { markMask } from "./spanScanner";
import type { EditorSelection, NoticeKind } from "./types";

export interface Region {
  start: number;
  end: number;
}

export interface Exclusions {
  blockMask: Uint8Array;
  displayMathMask: Uint8Array;
  displayMathRegions: Region[];
  inlineCodeRegions: Region[];
  inlineMathRegions: Region[];
}

const FENCE_PATTERN = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE_PATTERN = /^ {0,3}(`{3,}|~{3,})\s*$/;
const FRONTMATTER_DELIMITER = /^---\s*$/;
const FRONTMATTER_CLOSER = /^(?:---|\.\.\.)\s*$/;
const LIST_MARKER_PATTERN = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
const HEADING_PATTERN = /^ {0,3}#{1,6}(?:[ \t]+|$)/;

interface LeadingIndent {
  chars: number;
  columns: number;
}

interface ListMarker {
  contentIndent: number;
  rest: string;
}

function leadingIndent(text: string): LeadingIndent {
  let chars = 0;
  let columns = 0;

  while (chars < text.length) {
    const char = text.charAt(chars);
    if (char === " ") {
      columns += 1;
    } else if (char === "\t") {
      columns += 4 - (columns % 4);
    } else {
      break;
    }
    chars += 1;
  }

  return { chars, columns };
}

/**
 * 去掉行首的引用块标记，返回剩余内容。
 * 这样 `>     code` 中的四空格缩进可以按引用块内的相对缩进判断。
 */
function stripBlockquotePrefix(text: string): string {
  let index = 0;

  for (;;) {
    let probe = index;
    let spaces = 0;
    while (probe < text.length && text.charAt(probe) === " " && spaces < 3) {
      probe += 1;
      spaces += 1;
    }
    if (text.charAt(probe) !== ">") {
      break;
    }
    probe += 1;
    if (text.charAt(probe) === " " || text.charAt(probe) === "\t") {
      probe += 1;
    }
    index = probe;
  }

  return text.slice(index);
}

function parseListMarker(text: string, indentChars: number, indentColumns: number): ListMarker | null {
  const rest = text.slice(indentChars);
  const match = LIST_MARKER_PATTERN.exec(rest);
  if (match === null) {
    return null;
  }

  const markerWithSpacing = match[0];
  const markerWidth = markerWithSpacing.replace(/[ \t]+$/, "").length;
  const spacing = markerWithSpacing.slice(markerWidth);
  let spacingColumns = 0;

  for (const char of spacing) {
    if (char === "\t") {
      spacingColumns += 4 - ((indentColumns + markerWidth + spacingColumns) % 4);
    } else {
      spacingColumns += 1;
    }
  }

  // CommonMark：标记后有 1-4 个空格时内容缩进为标记宽度加空格数；
  // 超过 4 个空格时只算 1 个，其余空格属于内容。
  const offset = spacingColumns === 0 ? 1 : spacingColumns > 4 ? 1 : spacingColumns;

  return {
    contentIndent: markerWidth + offset,
    rest: rest.slice(markerWithSpacing.length),
  };
}

/**
 * 标记 CommonMark 风格的缩进代码块（4 空格或 Tab）。
 *
 * 关键近似：
 * - 缩进代码块不能打断段落，因此只有空行/块级结构之后才可能开始；
 * - 列表项内的缩进相对于列表内容缩进计算，避免把列表续行误判为代码块；
 * - 引用块前缀先剥离，块内缩进按相对缩进计算。
 */
function markIndentedCodeBlocks(
  lines: ReturnType<typeof splitLines>,
  blockMask: Uint8Array,
): void {
  const listStack: { contentIndent: number }[] = [];
  let paragraphOpen = false;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined) {
      break;
    }

    if (blockMask[line.start] === 1) {
      paragraphOpen = false;
      index += 1;
      continue;
    }

    const content = stripBlockquotePrefix(line.text);
    if (content.trim() === "") {
      paragraphOpen = false;
      index += 1;
      continue;
    }

    const indentInfo = leadingIndent(content);
    while (
      listStack.length > 0 &&
      (listStack[listStack.length - 1]?.contentIndent ?? 0) > indentInfo.columns
    ) {
      listStack.pop();
    }
    const baseIndent = listStack[listStack.length - 1]?.contentIndent ?? 0;
    const marker = parseListMarker(content, indentInfo.chars, indentInfo.columns);
    const isIndented = indentInfo.columns >= baseIndent + 4;

    if (isIndented) {
      if (paragraphOpen) {
        paragraphOpen = true;
        index += 1;
        continue;
      }

      markMask(blockMask, line.start, line.newlineStart);
      let cursor = index + 1;
      while (cursor < lines.length) {
        const next = lines[cursor];
        if (next === undefined || blockMask[next.start] === 1) {
          break;
        }
        const nextContent = stripBlockquotePrefix(next.text);
        if (nextContent.trim() === "") {
          markMask(blockMask, next.start, next.newlineStart);
          cursor += 1;
          continue;
        }
        if (leadingIndent(nextContent).columns < baseIndent + 4) {
          break;
        }
        markMask(blockMask, next.start, next.newlineStart);
        cursor += 1;
      }

      paragraphOpen = false;
      index = cursor;
      continue;
    }

    if (marker !== null) {
      listStack.push({ contentIndent: indentInfo.columns + marker.contentIndent });
      paragraphOpen = marker.rest.trim() !== "";
      index += 1;
      continue;
    }

    if (
      isThematicBreak(content) ||
      isSetextUnderline(content) ||
      HEADING_PATTERN.test(content)
    ) {
      paragraphOpen = false;
      index += 1;
      continue;
    }

    paragraphOpen = true;
    index += 1;
  }
}

export function buildExclusions(doc: string, insideManagedMask: Uint8Array): Exclusions {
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

  markIndentedCodeBlocks(lines, blockMask);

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

export function selectionIsExcluded(selection: EditorSelection, exclusions: Exclusions): boolean {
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

  return exclusions.inlineCodeRegions.some(
    (region) => selection.from >= region.start && selection.to <= region.end,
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

export function computeNotices(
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
