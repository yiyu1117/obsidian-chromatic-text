import { normalizeHex } from "../hex";
import { PRESET_PALETTE, isPresetColor } from "../palette";
import { computeEmphasisActions } from "./emphasis";
import {
  buildExclusions,
  computeNotices,
  selectionIsExcluded,
  type Exclusions,
} from "./exclusions";
import {
  buildInsideManagedMask,
  buildMarkupMask,
  colorKey,
  extrasKey,
  scanColorSpans,
  type ManagedSpan,
  type SpanExtras,
  type StoredColor,
} from "./spanScanner";
import { buildStructure, type DocumentStructure } from "./structure";
import type {
  ColorAction,
  ColorActionResult,
  EditorSelection,
} from "./types";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const INLINE_HTML_TAG = /^<\/?[a-zA-Z][^>]*>/;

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

function isSelectionValid(doc: string, selection: EditorSelection): boolean {
  return (
    Number.isInteger(selection.from) &&
    Number.isInteger(selection.to) &&
    selection.from >= 0 &&
    selection.to <= doc.length &&
    selection.from < selection.to
  );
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
