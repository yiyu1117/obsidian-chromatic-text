import { normalizeHex } from "../hex";
import { isPresetColor, type PresetColor } from "../palette";

export type StoredColor =
  | { kind: "preset"; name: PresetColor }
  | { kind: "custom"; hex: string }
  | { kind: "legacy"; raw: string };

export interface SpanExtras {
  classes: string[];
  attrs: string[];
  styles: string[];
}

export interface ManagedSpan {
  openStart: number;
  innerStart: number;
  innerEnd: number;
  closeEnd: number;
  inner: string;
  fg?: StoredColor;
  bg?: StoredColor;
  fgUnmanageable: boolean;
  bgUnmanageable: boolean;
  extras: SpanExtras;
  nested: boolean;
  unmanageable: boolean;
}

const OPEN_TAG_PATTERN = /<(span|font)\b([^>]*)>/gi;

export function colorKey(value: StoredColor | undefined): string {
  if (value === undefined) {
    return "";
  }
  if (value.kind === "preset") {
    return `preset:${value.name}`;
  }
  if (value.kind === "custom") {
    return `custom:${value.hex}`;
  }
  return `legacy:${value.raw}`;
}

export function extrasKey(extras: SpanExtras | undefined): string {
  if (
    extras === undefined ||
    (extras.classes.length === 0 && extras.attrs.length === 0 && extras.styles.length === 0)
  ) {
    return "";
  }
  return `${extras.classes.join(" ")}|${extras.attrs.join(" ")}|${extras.styles.join(";")}`;
}

interface ParsedAttributes {
  classes: string[];
  styles: string[];
  attrs: string[];
  color?: string;
  backgroundColor?: string;
}

function parseCustomColor(value: string | undefined): StoredColor | undefined {
  if (value === undefined) {
    return undefined;
  }
  const hex = normalizeHex(value);
  return hex === null ? undefined : { kind: "custom", hex };
}

function parseAttributes(raw: string, tagName: "span" | "font"): ParsedAttributes {
  const parsed: ParsedAttributes = { classes: [], styles: [], attrs: [] };
  const pattern =
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(raw)) !== null) {
    const name = (match[1] ?? "").toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";

    if (name === "class") {
      parsed.classes.push(...value.split(/\s+/).filter((token) => token !== ""));
    } else if (name === "style") {
      for (const declaration of value.split(";")) {
        const colon = declaration.indexOf(":");
        if (colon < 0) {
          const trimmed = declaration.trim();
          if (trimmed !== "") {
            parsed.styles.push(trimmed);
          }
          continue;
        }
        const property = declaration.slice(0, colon).trim();
        const propertyValue = declaration.slice(colon + 1).trim();
        if (propertyValue === "") {
          continue;
        }
        const lower = property.toLowerCase();
        if (lower === "color") {
          parsed.color = propertyValue;
        } else if (lower === "background-color") {
          parsed.backgroundColor = propertyValue;
        } else {
          parsed.styles.push(`${property}:${propertyValue}`);
        }
      }
    } else if (name === "color" && tagName === "font") {
      parsed.color = value;
    } else {
      parsed.attrs.push(match[0].trim());
    }
  }

  return parsed;
}

function findMatchingClose(
  doc: string,
  tagName: "span" | "font",
  from: number,
): { innerEnd: number; closeEnd: number; nested: boolean } | null {
  const openPattern = tagName === "span" ? /<span\b/gi : /<font\b/gi;
  const closePattern = tagName === "span" ? /<\/span>/gi : /<\/font>/gi;
  let depth = 1;
  let cursor = from;
  let nested = false;

  while (cursor < doc.length) {
    closePattern.lastIndex = cursor;
    const close = closePattern.exec(doc);
    if (close === null) {
      return null;
    }

    openPattern.lastIndex = cursor;
    const open = openPattern.exec(doc);
    if (open !== null && open.index < close.index) {
      depth += 1;
      nested = true;
      cursor = open.index + open[0].length;
      continue;
    }

    depth -= 1;
    cursor = close.index + close[0].length;
    if (depth === 0) {
      return { innerEnd: close.index, closeEnd: cursor, nested };
    }
  }

  return null;
}

export function scanColorSpans(doc: string): ManagedSpan[] {
  const spans: ManagedSpan[] = [];
  const pattern = new RegExp(OPEN_TAG_PATTERN.source, "gi");
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(doc)) !== null) {
    const tagName = (match[1] ?? "").toLowerCase();
    if (tagName !== "span" && tagName !== "font") {
      continue;
    }

    const openStart = match.index;
    const innerStart = openStart + match[0].length;
    const closing = findMatchingClose(doc, tagName, innerStart);
    if (closing === null) {
      continue;
    }

    const attributes = parseAttributes(match[2] ?? "", tagName);
    let fg: StoredColor | undefined;
    let bg: StoredColor | undefined;
    let fgUnmanageable = false;
    let bgUnmanageable = false;
    const nested = closing.nested;

    for (const token of attributes.classes) {
      if (token.startsWith("ct-fg-")) {
        const name = token.slice("ct-fg-".length);
        if (isPresetColor(name)) {
          fg = { kind: "preset", name };
        } else if (name === "custom") {
          fg = parseCustomColor(attributes.color);
          if (fg === undefined) {
            fgUnmanageable = true;
          }
        } else {
          fgUnmanageable = true;
        }
      } else if (token.startsWith("ct-bg-")) {
        const name = token.slice("ct-bg-".length);
        if (isPresetColor(name)) {
          bg = { kind: "preset", name };
        } else if (name === "custom") {
          bg = parseCustomColor(attributes.backgroundColor);
          if (bg === undefined) {
            bgUnmanageable = true;
          }
        } else {
          bgUnmanageable = true;
        }
      }
    }

    if (fg === undefined && !fgUnmanageable && attributes.color !== undefined) {
      fg = { kind: "legacy", raw: attributes.color };
    }
    if (bg === undefined && !bgUnmanageable && attributes.backgroundColor !== undefined) {
      bg = { kind: "legacy", raw: attributes.backgroundColor };
    }

    const extras: SpanExtras = {
      classes: attributes.classes.filter(
        (token) => !token.startsWith("ct-fg-") && !token.startsWith("ct-bg-"),
      ),
      attrs: attributes.attrs,
      styles: attributes.styles,
    };
    const unmanageable = nested || fgUnmanageable || bgUnmanageable;

    if (fg !== undefined || bg !== undefined || unmanageable) {
      spans.push({
        openStart,
        innerStart,
        innerEnd: closing.innerEnd,
        closeEnd: closing.closeEnd,
        inner: doc.slice(innerStart, closing.innerEnd),
        fg,
        bg,
        fgUnmanageable,
        bgUnmanageable,
        extras,
        nested,
        unmanageable,
      });
    }

    pattern.lastIndex = closing.closeEnd;
  }

  return spans;
}

export function markMask(mask: Uint8Array, from: number, to: number): void {
  for (let p = Math.max(0, from); p < to && p < mask.length; p++) {
    mask[p] = 1;
  }
}

export function buildInsideManagedMask(doc: string, spans: ManagedSpan[]): Uint8Array {
  const mask = new Uint8Array(doc.length);
  for (const span of spans) {
    if (!span.unmanageable) {
      markMask(mask, span.innerStart, span.innerEnd);
    }
  }
  return mask;
}

export function buildMarkupMask(doc: string, spans: ManagedSpan[]): Uint8Array {
  const mask = new Uint8Array(doc.length);
  for (const span of spans) {
    markMask(mask, span.openStart, span.innerStart);
    markMask(mask, span.innerEnd, span.closeEnd);
  }
  return mask;
}
