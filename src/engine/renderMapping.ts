const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export interface RenderedSourceMap {
  text: string;
  /** 第 i 个渲染 code unit 对应的源码偏移；最后一项为内层结束位置。 */
  offsets: number[];
}

export interface RenderMapOptions {
  /**
   * 解码内置表之外的命名实体。调用方（DOM 适配层）可传入浏览器解码器，
   * 使 `&copy;` 等实体也能参与映射；纯函数测试默认不提供。
   */
  decodeNamedEntity?: (name: string) => string | null;
}

interface DecodedEntity {
  text: string;
  length: number;
}

function decodeEntity(
  inner: string,
  index: number,
  options: RenderMapOptions,
): DecodedEntity | null {
  const semicolon = inner.indexOf(";", index + 1);
  if (semicolon < 0 || semicolon - index > 12) {
    return null;
  }

  const body = inner.slice(index + 1, semicolon);
  if (body.startsWith("#")) {
    const isHex = body.charAt(1).toLowerCase() === "x";
    const digits = isHex ? body.slice(2) : body.slice(1);
    if (digits === "" || digits.length > 6 || !/^[0-9a-fA-F]+$/.test(digits)) {
      return null;
    }
    const code = Number.parseInt(digits, isHex ? 16 : 10);
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
      return null;
    }
    if (code >= 0xd800 && code <= 0xdfff) {
      return null;
    }
    return {
      text: String.fromCodePoint(code),
      length: semicolon - index + 1,
    };
  }

  if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(body)) {
    return null;
  }

  let decoded = NAMED_ENTITIES[body];
  if (decoded === undefined && options.decodeNamedEntity !== undefined) {
    try {
      decoded = options.decodeNamedEntity(body) ?? undefined;
    } catch {
      decoded = undefined;
    }
  }
  if (decoded === undefined) {
    return null;
  }
  return { text: decoded, length: semicolon - index + 1 };
}

/**
 * 返回 `>` 之后的位置；不是 HTML 标记时返回 null。
 * 引号内的 `>` 不会结束标记，注释整体跳过。
 */
function skipMarkup(inner: string, index: number): number | null {
  if (inner.startsWith("<!--", index)) {
    const end = inner.indexOf("-->", index + 4);
    return end < 0 ? null : end + 3;
  }

  const next = inner.charAt(index + 1);
  if (!(next === "/" || next === "!" || next === "?" || /[a-zA-Z]/.test(next))) {
    return null;
  }

  let quote: string | null = null;
  for (let i = index + 1; i < inner.length; i++) {
    const char = inner.charAt(i);
    if (quote !== null) {
      if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === ">") {
      return i + 1;
    }
  }
  return null;
}

/**
 * 把颜色 span 的内联 HTML 解析为“渲染文本 + 渲染偏移 → 源码偏移”映射。
 * 纯函数，不接触 DOM；标签与注释不占渲染偏移，HTML 实体解码为一个渲染字符。
 */
export function buildRenderedSourceMap(
  inner: string,
  innerStart: number,
  options: RenderMapOptions = {},
): RenderedSourceMap {
  const chunks: string[] = [];
  const offsets: number[] = [];
  let index = 0;

  while (index < inner.length) {
    const char = inner.charAt(index);

    if (char === "<") {
      const markupEnd = skipMarkup(inner, index);
      if (markupEnd !== null) {
        index = markupEnd;
        continue;
      }
    }

    if (char === "&") {
      const entity = decodeEntity(inner, index, options);
      if (entity !== null) {
        chunks.push(entity.text);
        for (let unit = 0; unit < entity.text.length; unit++) {
          offsets.push(innerStart + index);
        }
        index += entity.length;
        continue;
      }
    }

    chunks.push(char);
    offsets.push(innerStart + index);
    index += 1;
  }

  offsets.push(innerStart + inner.length);
  return { text: chunks.join(""), offsets };
}
