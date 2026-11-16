import { describe, expect, it } from "vitest";
import { buildRenderedSourceMap } from "./renderMapping";

interface MapCase {
  name: string;
  inner: string;
  innerStart: number;
  offset: number;
  expected: number;
}

const cases: MapCase[] = [
  {
    name: "纯文本：起点映射到内层起点",
    inner: "文字",
    innerStart: 100,
    offset: 0,
    expected: 100,
  },
  {
    name: "纯文本：内部偏移逐字映射",
    inner: "文字",
    innerStart: 100,
    offset: 1,
    expected: 101,
  },
  {
    name: "纯文本：末尾映射到内层结束位置",
    inner: "文字",
    innerStart: 100,
    offset: 2,
    expected: 102,
  },
  {
    name: "粗体标签不占渲染偏移",
    inner: "<b>粗体</b>",
    innerStart: 10,
    offset: 0,
    expected: 13,
  },
  {
    name: "粗体标签内部的第二个字映射到源码对应位置",
    inner: "<b>粗体</b>",
    innerStart: 10,
    offset: 2,
    expected: 19,
  },
  {
    name: "嵌套标签之间的文字仍正确映射",
    inner: "前<b><i>中</i></b>后",
    innerStart: 0,
    offset: 1,
    expected: 7,
  },
  {
    name: "HTML 实体只占一个渲染偏移并映射到实体起点",
    inner: "a&amp;b",
    innerStart: 0,
    offset: 1,
    expected: 1,
  },
  {
    name: "HTML 实体之后的文字映射跳过整个实体",
    inner: "a&amp;b",
    innerStart: 0,
    offset: 2,
    expected: 6,
  },
  {
    name: "数字实体之后映射到内层结束",
    inner: "&#65;",
    innerStart: 0,
    offset: 1,
    expected: 5,
  },
  {
    name: "十六进制数字实体映射到实体起点",
    inner: "&#x1F600;",
    innerStart: 0,
    offset: 0,
    expected: 0,
  },
  {
    name: "代理对逐 code unit 映射",
    inner: "😀",
    innerStart: 0,
    offset: 1,
    expected: 1,
  },
  {
    name: "标签内带引号包裹的 > 时仍能跳过整个标签",
    inner: '<span title="a>b">文字</span>',
    innerStart: 5,
    offset: 1,
    expected: 5 + 18 + 1,
  },
  {
    name: "自闭合标签不产生渲染字符",
    inner: "a<br/>b",
    innerStart: 0,
    offset: 1,
    expected: 6,
  },
  {
    name: "HTML 注释不产生渲染字符",
    inner: "a<!--x-->b",
    innerStart: 0,
    offset: 1,
    expected: 9,
  },
  {
    name: "无法识别的实体按字面量 & 处理",
    inner: "&bogus;",
    innerStart: 0,
    offset: 1,
    expected: 1,
  },
  {
    name: "空内层只允许 0 偏移",
    inner: "",
    innerStart: 42,
    offset: 0,
    expected: 42,
  },
];

describe("buildRenderedSourceMap 偏移映射", () => {
  it.each(cases)("$name", ({ inner, innerStart, offset, expected }) => {
    expect(buildRenderedSourceMap(inner, innerStart).offsets[offset]).toBe(expected);
  });
});

describe("命名实体解码", () => {
  it("使用调用方提供的解码器处理内置表之外的实体", () => {
    const map = buildRenderedSourceMap("a&copy;b", 0, {
      decodeNamedEntity: (name) => (name === "copy" ? "©" : null),
    });
    expect(map.text).toBe("a©b");
    expect(map.offsets).toEqual([0, 1, 7, 8]);
  });

  it("解码器返回 null 时按字面量处理", () => {
    const map = buildRenderedSourceMap("&unknown;", 0, {
      decodeNamedEntity: () => null,
    });
    expect(map.text).toBe("&unknown;");
  });
});

describe("buildRenderedSourceMap", () => {
  it("返回渲染文本与源码偏移表", () => {
    expect(buildRenderedSourceMap("a&amp;<b>粗</b>", 10)).toEqual({
      text: "a&粗",
      offsets: [10, 11, 19, 24],
    });
  });

  it("渲染文本与偏移表长度始终相差一", () => {
    const map = buildRenderedSourceMap("<b>😀</b>&lt;", 0);
    expect(map.text).toBe("😀<");
    expect(map.offsets).toHaveLength(map.text.length + 1);
  });
});
