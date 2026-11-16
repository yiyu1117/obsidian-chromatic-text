import { normalizeHex } from "../hex";
import {
  isNativeHighlightColor,
  nativeEmojiFor,
  nativeFallbackPreset,
  type NativeHighlightColor,
} from "../nativeHighlight";
import { PRESET_PALETTE, isPresetColor } from "../palette";
import { analyzeDocument, rangeOverlaps } from "./analysis";
import { computeEmphasisActions } from "./emphasis";
import { computeNotices, selectionIsExcluded } from "./exclusions";
import {
  colorKey,
  extrasKey,
  markMask,
  type SpanExtras,
  type StoredColor,
} from "./spanScanner";
import type {
  ColorAction,
  ColorActionOptions,
  ColorActionResult,
  ColorValue,
  EditorSelection,
  NativeColor,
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

type BackgroundStorage =
  | { form: "span"; color: StoredColor }
  | { form: "native"; name: NativeHighlightColor; marker: string };

type BackgroundIntent =
  | { kind: "native"; name: NativeHighlightColor }
  | { kind: "span"; color: StoredColor };

type OutputMode = "none" | "span" | "native";

function isNativeColorValue(value: ColorValue): value is NativeColor {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { kind?: unknown }).kind === "native"
  );
}

function hasExtras(extras: SpanExtras | undefined): boolean {
  return (
    extras !== undefined &&
    (extras.classes.length > 0 || extras.attrs.length > 0 || extras.styles.length > 0)
  );
}

function storedColorSemanticKey(color: StoredColor): string {
  if (color.kind === "preset") {
    return `name:${color.name}`;
  }
  if (color.kind === "custom") {
    return `custom:${color.hex}`;
  }
  return `legacy:${color.raw}`;
}

function backgroundSemanticKey(bg: BackgroundStorage): string {
  if (bg.form === "native") {
    return `name:${bg.name}`;
  }
  return storedColorSemanticKey(bg.color);
}

function spanColorOf(bg: BackgroundStorage | undefined): StoredColor | undefined {
  if (bg === undefined) {
    return undefined;
  }
  if (bg.form === "native") {
    return { kind: "preset", name: nativeFallbackPreset(bg.name) };
  }
  return bg.color;
}

function backgroundStorageKey(bg: BackgroundStorage | undefined): string {
  if (bg === undefined) {
    return "";
  }
  if (bg.form === "native") {
    return `native|${bg.name}|${bg.marker}`;
  }
  return `span|${colorKey(bg.color)}`;
}

function backgroundIntentFor(
  nativeName: NativeHighlightColor | undefined,
  setColor: StoredColor | undefined,
  nativeHighlights: boolean,
): BackgroundIntent | null {
  if (nativeName !== undefined) {
    return { kind: "native", name: nativeName };
  }
  if (setColor === undefined) {
    return null;
  }
  if (
    setColor.kind === "preset" &&
    isNativeHighlightColor(setColor.name) &&
    nativeHighlights
  ) {
    return { kind: "native", name: setColor.name };
  }
  return { kind: "span", color: setColor };
}

function applyBackgroundIntent(
  current: BackgroundStorage | undefined,
  intent: BackgroundIntent,
  fg: StoredColor | undefined,
  extras: SpanExtras | undefined,
  nativeHighlights: boolean,
): BackgroundStorage {
  const requestedKey =
    intent.kind === "native"
      ? `name:${intent.name}`
      : storedColorSemanticKey(intent.color);

  // 同一语义色保留原有存储形式：span 不被迁移为原生，原生标记也不被无意义改写。
  if (current !== undefined && backgroundSemanticKey(current) === requestedKey) {
    return current;
  }

  if (intent.kind === "native") {
    const supported = intent.name === "default" || nativeHighlights;
    if (supported && fg === undefined && !hasExtras(extras)) {
      return {
        form: "native",
        name: intent.name,
        marker: nativeEmojiFor(intent.name),
      };
    }
    return {
      form: "span",
      color: { kind: "preset", name: nativeFallbackPreset(intent.name) },
    };
  }

  return { form: "span", color: intent.color };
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
      rangeOverlaps(span, selection.from, selection.to) &&
      (span.unmanageable || span.inner.includes("<span")),
  );
  const blockedByNative = analysis.natives.some(
    (native) =>
      rangeOverlaps(native, selection.from, selection.to) && native.unmanageable,
  );
  if (blockedBySpan || blockedByNative) {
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

interface NativeRunState {
  key: string;
  from: number;
  to: number;
  overridden: boolean;
}

/**
 * 相邻的两个原生高亮会生成 `====`，Obsidian 对连续等号的分隔符解析不可靠。
 * 当一段原生背景紧邻另一段原生背景（包括替换范围边界外已有的原生高亮）时，
 * 把后一段降级为 span 背景，保证输出始终是合法的独立高亮。
 */
function computeNativeAdjacencyOverrides(
  doc: string,
  replaceFrom: number,
  replaceTo: number,
  markupMask: Uint8Array,
  protectedMask: Uint8Array,
  baseModeAt: (position: number) => OutputMode,
  nativeKeyAt: (position: number) => string,
  startsAfterNativeClose: boolean,
  endsBeforeNativeOpen: boolean,
): Uint8Array {
  const overrides = new Uint8Array(doc.length);
  let current: NativeRunState | null = null;
  let previousNativeKey: string | null = null;
  let emittedAny = false;
  let emittedAfterLastNative = true;

  const endCurrent = (): NativeRunState | null => {
    if (current === null) {
      return null;
    }
    const finished = current;
    if (finished.overridden) {
      markMask(overrides, finished.from, finished.to);
      previousNativeKey = null;
    } else {
      previousNativeKey = finished.key;
    }
    current = null;
    return finished;
  };

  const emitNonNative = (): void => {
    endCurrent();
    previousNativeKey = null;
    emittedAny = true;
    emittedAfterLastNative = true;
  };

  for (let position = replaceFrom; position < replaceTo; position++) {
    if (markupMask[position] === 1) {
      continue;
    }
    if (protectedMask[position] === 1) {
      emitNonNative();
      continue;
    }

    const char = doc.charAt(position);
    if (char === "\n" || char === "\r") {
      emitNonNative();
      continue;
    }

    const mode = baseModeAt(position);
    if (mode !== "native") {
      emitNonNative();
      continue;
    }

    const key = nativeKeyAt(position);
    if (current !== null && current.key === key) {
      current.to = position + 1;
      emittedAny = true;
      emittedAfterLastNative = false;
      continue;
    }

    if (current !== null) {
      endCurrent();
    }

    const boundaryOverride: boolean = !emittedAny && startsAfterNativeClose;
    const adjacentOverride: boolean =
      previousNativeKey !== null && previousNativeKey !== key;

    current = {
      key,
      from: position,
      to: position + 1,
      overridden: boundaryOverride || adjacentOverride,
    };
    previousNativeKey = null;
    emittedAny = true;
    emittedAfterLastNative = false;
  }

  const finalRun = endCurrent();

  if (
    endsBeforeNativeOpen &&
    !emittedAfterLastNative &&
    finalRun !== null &&
    !finalRun.overridden
  ) {
    markMask(overrides, finalRun.from, finalRun.to);
  }

  return overrides;
}

export function applyColorAction(
  doc: string,
  selection: EditorSelection,
  action: ColorAction,
  options: ColorActionOptions = {},
): ColorActionResult | null {
  if (!isSelectionValid(doc, selection)) {
    return null;
  }

  const nativeHighlights = options.nativeHighlights === true;

  let setColor: StoredColor | undefined;
  let nativeIntent: NativeHighlightColor | undefined;
  if (action.kind === "set") {
    if (isNativeColorValue(action.color)) {
      if (action.target !== "background") {
        return null;
      }
      if (!isNativeHighlightColor(action.color.name)) {
        return null;
      }
      nativeIntent = action.color.name;
    } else if (typeof action.color === "string") {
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
  const {
    spans,
    natives,
    structure,
    exclusions,
    insideManagedMask,
    insideColoredMask,
    markupMask,
  } = analysis;

  if (selectionIsExcluded(selection, exclusions)) {
    return null;
  }

  let replaceFrom = selection.from;
  let replaceTo = selection.to;
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const span of spans) {
      if (rangeOverlaps(span, replaceFrom, replaceTo)) {
        const nextFrom = Math.min(replaceFrom, span.openStart);
        const nextTo = Math.max(replaceTo, span.closeEnd);
        if (nextFrom !== replaceFrom || nextTo !== replaceTo) {
          replaceFrom = nextFrom;
          replaceTo = nextTo;
          expanded = true;
        }
      }
    }
    for (const native of natives) {
      if (rangeOverlaps(native, replaceFrom, replaceTo)) {
        const nextFrom = Math.min(replaceFrom, native.openStart);
        const nextTo = Math.max(replaceTo, native.closeEnd);
        if (nextFrom !== replaceFrom || nextTo !== replaceTo) {
          replaceFrom = nextFrom;
          replaceTo = nextTo;
          expanded = true;
        }
      }
    }
  }

  const affectedSpans = spans.filter((span) =>
    rangeOverlaps(span, replaceFrom, replaceTo),
  );
  const affectedNatives = natives.filter((native) =>
    rangeOverlaps(native, replaceFrom, replaceTo),
  );
  if (
    affectedSpans.some((span) => span.unmanageable || span.inner.includes("<span")) ||
    affectedNatives.some((native) => native.unmanageable)
  ) {
    return null;
  }

  const fgAt = new Array<StoredColor | undefined>(doc.length).fill(undefined);
  const bgAt = new Array<BackgroundStorage | undefined>(doc.length).fill(undefined);
  const extrasAt = new Array<SpanExtras | undefined>(doc.length).fill(undefined);

  for (const span of affectedSpans) {
    for (let p = span.innerStart; p < span.innerEnd && p < doc.length; p++) {
      fgAt[p] = span.fg;
      bgAt[p] = span.bg !== undefined ? { form: "span", color: span.bg } : undefined;
      extrasAt[p] = span.extras;
    }
  }
  for (const native of affectedNatives) {
    for (let p = native.innerStart; p < native.innerEnd && p < doc.length; p++) {
      bgAt[p] = { form: "native", name: native.color, marker: native.marker };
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

  const backgroundIntent =
    action.kind === "set" && action.target === "background"
      ? backgroundIntentFor(nativeIntent, setColor, nativeHighlights)
      : null;

  let changed = false;
  for (let p = replaceFrom; p < replaceTo; p++) {
    if (!isSelected(p) || !isColorable(p)) {
      continue;
    }
    if (action.kind === "set") {
      if (action.target === "text") {
        if (setColor !== undefined && colorKey(fgAt[p]) !== colorKey(setColor)) {
          fgAt[p] = setColor;
          changed = true;
        }
      } else if (backgroundIntent !== null) {
        const next = applyBackgroundIntent(
          bgAt[p],
          backgroundIntent,
          fgAt[p],
          extrasAt[p],
          nativeHighlights,
        );
        if (backgroundStorageKey(next) !== backgroundStorageKey(bgAt[p])) {
          bgAt[p] = next;
          changed = true;
        }
      }
    } else if (action.target === "text") {
      if (fgAt[p] !== undefined) {
        fgAt[p] = undefined;
        changed = true;
      }
    } else if (bgAt[p] !== undefined) {
      bgAt[p] = undefined;
      changed = true;
    }
  }

  if (!changed) {
    const original = doc.slice(replaceFrom, replaceTo);
    return {
      doc,
      replace: { from: replaceFrom, to: replaceTo, text: original },
      selection: { from: replaceFrom, to: replaceFrom + original.length },
      notices: [],
      changed: false,
    };
  }

  const baseOutputModeAt = (position: number): OutputMode => {
    const fg = fgAt[position];
    const bg = bgAt[position];
    const extras = extrasAt[position];
    if (fg === undefined && bg === undefined && !hasExtras(extras)) {
      return "none";
    }
    if (
      bg !== undefined &&
      bg.form === "native" &&
      fg === undefined &&
      !hasExtras(extras) &&
      (nativeHighlights || bg.name === "default")
    ) {
      return "native";
    }
    return "span";
  };

  const nativeKeyAt = (position: number): string => {
    const bg = bgAt[position];
    return bg?.form === "native" ? `native|${bg.name}|${bg.marker}` : "native||";
  };

  const modeOverrides = computeNativeAdjacencyOverrides(
    doc,
    replaceFrom,
    replaceTo,
    markupMask,
    structure.protectedMask,
    baseOutputModeAt,
    nativeKeyAt,
    natives.some((native) => native.closeEnd === replaceFrom),
    natives.some((native) => native.openStart === replaceTo),
  );

  const outputModeAt = (position: number): OutputMode =>
    modeOverrides[position] === 1 ? "span" : baseOutputModeAt(position);

  const uniformKeyAt = (position: number): string =>
    `${colorKey(fgAt[position])}|${colorKey(spanColorOf(bgAt[position]))}|${extrasKey(extrasAt[position])}|${outputModeAt(position)}`;

  const isUniformRange = (from: number, to: number): boolean => {
    const key = uniformKeyAt(from);
    for (let p = from; p < to; p++) {
      if (markupMask[p] === 1 || structure.protectedMask[p] === 1) {
        return false;
      }
      if (
        (doc.charAt(p) === "\n" || doc.charAt(p) === "\r") &&
        structure.joinableNewlineMask[p] !== 1
      ) {
        return false;
      }
      if (uniformKeyAt(p) !== key) {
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
      (fgAt[position] !== undefined || bgAt[position] !== undefined) &&
      outputModeAt(position) === "span",
    isUniformRange,
  );

  const parts: string[] = [];
  let openKey: string | null = null;
  let openMode: "span" | "native" | null = null;

  const closeContainer = (): void => {
    if (openMode === "span") {
      parts.push("</span>");
    } else if (openMode === "native") {
      parts.push("==");
    }
    openKey = null;
    openMode = null;
  };

  const containerKeyAt = (position: number): string | null => {
    const mode = outputModeAt(position);
    if (mode === "none") {
      return null;
    }
    if (mode === "native") {
      const bg = bgAt[position];
      return bg?.form === "native" ? `native|${bg.name}|${bg.marker}` : "native||";
    }
    return `span|${colorKey(fgAt[position])}|${colorKey(spanColorOf(bgAt[position]))}|${extrasKey(extrasAt[position])}`;
  };

  const ensureContainer = (position: number): void => {
    const key = containerKeyAt(position);
    if (key === null) {
      closeContainer();
      return;
    }
    const mode = outputModeAt(position);
    if (openKey === key && openMode === mode) {
      return;
    }

    closeContainer();

    if (mode === "native") {
      const bg = bgAt[position];
      const marker = bg?.form === "native" ? bg.marker : "";
      parts.push(`==${marker}`);
      openKey = key;
      openMode = "native";
      return;
    }

    const openTag = buildOpenTag(fgAt[position], spanColorOf(bgAt[position]), extrasAt[position]);
    if (openTag !== "") {
      parts.push(openTag);
      openKey = key;
      openMode = "span";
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
      closeContainer();
      parts.push(char);
      cursor += 1;
      continue;
    }

    if (char === "\n" || char === "\r") {
      const mode = outputModeAt(cursor);
      if (mode === "span" && structure.joinableNewlineMask[cursor] === 1) {
        ensureContainer(cursor);
        parts.push(char);
      } else {
        closeContainer();
        parts.push(char);
      }
      cursor += 1;
      continue;
    }

    const emphasis = emphasisActions.get(cursor);
    if (emphasis !== undefined) {
      ensureContainer(cursor);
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
        closeContainer();
        parts.push(inlineTag[0]);
        cursor += inlineTag[0].length;
        continue;
      }
    }

    const mode = outputModeAt(cursor);
    ensureContainer(cursor);

    const needsEscape =
      isSelected(cursor) &&
      mode !== "none" &&
      insideColoredMask[cursor] === 0 &&
      (fgAt[cursor] !== undefined || bgAt[cursor] !== undefined);

    parts.push(needsEscape ? escapeHtml(char) : char);
    cursor += 1;
  }

  closeContainer();

  const text = parts.join("");

  let spanGeneratedForSelection = false;
  for (let p = selection.from; p < selection.to; p++) {
    if (isSelected(p) && isColorable(p) && outputModeAt(p) === "span") {
      spanGeneratedForSelection = true;
      break;
    }
  }

  const notices =
    action.kind === "set" && spanGeneratedForSelection
      ? computeNotices(doc, selection, exclusions, insideManagedMask)
      : [];

  return {
    doc: doc.slice(0, replaceFrom) + text + doc.slice(replaceTo),
    replace: { from: replaceFrom, to: replaceTo, text },
    selection: { from: replaceFrom, to: replaceFrom + text.length },
    notices,
  };
}
