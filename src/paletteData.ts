import { normalizeHex } from "./hex";

export const PALETTE_LIMIT = 100;
export const PALETTE_EXPORT_VERSION = 1;

export interface PaletteMergeResult {
  palette: string[];
  imported: number;
  skipped: number;
  truncated: number;
}

export type AddPaletteResult =
  | { ok: true; palette: string[] }
  | { ok: false; reason: "invalid" | "duplicate" | "limit" };

/**
 * 规范化并去重任意来源的色带数据；非数组、非字符串与无效 HEX 一律跳过。
 * 结果始终按原顺序排列并截断到上限。
 */
export function sanitizePalette(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const palette: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const hex = normalizeHex(item);
    if (hex === null || palette.includes(hex)) {
      continue;
    }
    palette.push(hex);
    if (palette.length >= PALETTE_LIMIT) {
      break;
    }
  }
  return palette;
}

export function addPaletteColor(
  palette: readonly string[],
  value: string,
): AddPaletteResult {
  const hex = normalizeHex(value);
  if (hex === null) {
    return { ok: false, reason: "invalid" };
  }

  const current = sanitizePalette(palette);
  if (current.includes(hex)) {
    return { ok: false, reason: "duplicate" };
  }
  if (current.length >= PALETTE_LIMIT) {
    return { ok: false, reason: "limit" };
  }
  return { ok: true, palette: [...current, hex] };
}

export function removePaletteColor(
  palette: readonly string[],
  value: string,
): string[] {
  const hex = normalizeHex(value);
  if (hex === null) {
    return [...palette];
  }
  return palette.filter((color) => color !== hex);
}

export function movePaletteColor(
  palette: readonly string[],
  from: number,
  to: number,
): string[] {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from >= palette.length ||
    to < 0 ||
    to >= palette.length ||
    from === to
  ) {
    return [...palette];
  }

  const next = [...palette];
  const [item] = next.splice(from, 1);
  if (item === undefined) {
    return next;
  }
  next.splice(to, 0, item);
  return next;
}

/**
 * 解析导入文件：接受纯数组或 `{ version, colors }` 对象。
 * 仅做结构校验，颜色项的规范化与去重交给 `mergePalette`。
 */
export function parsePaletteFile(text: string): unknown[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^﻿/, "")) as unknown;
  } catch {
    throw new Error("文件不是有效的 JSON。");
  }

  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed !== null && typeof parsed === "object") {
    const colors = (parsed as { colors?: unknown }).colors;
    if (Array.isArray(colors)) {
      return colors;
    }
  }

  throw new Error("文件格式不正确：需要颜色数组或包含 colors 数组的对象。");
}

export function mergePalette(
  existing: readonly string[],
  incoming: readonly unknown[],
): PaletteMergeResult {
  const palette = sanitizePalette(existing);
  let imported = 0;
  let skipped = 0;
  let truncated = 0;

  for (const item of incoming) {
    const hex = typeof item === "string" ? normalizeHex(item) : null;
    if (hex === null || palette.includes(hex)) {
      skipped += 1;
      continue;
    }
    if (palette.length >= PALETTE_LIMIT) {
      truncated += 1;
      continue;
    }
    palette.push(hex);
    imported += 1;
  }

  return { palette, imported, skipped, truncated };
}

export function serializePalette(palette: readonly string[]): string {
  return JSON.stringify(
    { version: PALETTE_EXPORT_VERSION, colors: [...palette] },
    null,
    2,
  );
}
