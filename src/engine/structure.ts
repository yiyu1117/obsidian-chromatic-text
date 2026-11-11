export type LineKind = "blank" | "table" | "table-separator" | "thematic-break" | "block" | "plain";

export interface RawLine {
  start: number;
  end: number;
  newlineStart: number;
  text: string;
}

interface LineInfo {
  start: number;
  end: number;
  newlineStart: number;
  kind: LineKind;
  joinableToNext: boolean;
}

export interface DocumentStructure {
  protectedMask: Uint8Array;
  joinableNewlineMask: Uint8Array;
}

const TABLE_SEPARATOR_CELL = /^\s*:?-+:?\s*$/;

export function isEscapedAt(text: string, index: number): boolean {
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

export function isThematicBreak(text: string): boolean {
  return /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(text);
}

export function isSetextUnderline(text: string): boolean {
  return /^ {0,3}=+\s*$/.test(text);
}

export function splitLines(doc: string): RawLine[] {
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

export function buildStructure(doc: string): DocumentStructure {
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
