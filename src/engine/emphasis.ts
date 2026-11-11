import type { EditorSelection } from "./types";
import { isEscapedAt } from "./structure";

export interface EmphasisAction {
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

export function computeEmphasisActions(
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
