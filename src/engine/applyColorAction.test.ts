import { describe, expect, it } from "vitest";
import { applyColorAction, isSelectionColorable } from "./applyColorAction";
import type { ColorAction, ColorActionResult, EditorSelection } from "./types";

interface ApplyCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  expected: ColorActionResult | null;
}

interface SetPresetCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  markup: string;
}

const setPresetCases: SetPresetCase[] = [
  {
    name: "文字色：红",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "red" },
    markup: '<span class="ct-fg-red" style="color:#d32f2f">文字</span>',
  },
  {
    name: "文字色：橙",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "orange" },
    markup: '<span class="ct-fg-orange" style="color:#e8590c">文字</span>',
  },
  {
    name: "文字色：黄",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "yellow" },
    markup: '<span class="ct-fg-yellow" style="color:#b08800">文字</span>',
  },
  {
    name: "文字色：绿",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "green" },
    markup: '<span class="ct-fg-green" style="color:#2b8a3e">文字</span>',
  },
  {
    name: "文字色：青",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "cyan" },
    markup: '<span class="ct-fg-cyan" style="color:#0b7285">文字</span>',
  },
  {
    name: "文字色：蓝",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "blue" },
    markup: '<span class="ct-fg-blue" style="color:#1971c2">文字</span>',
  },
  {
    name: "文字色：紫",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "purple" },
    markup: '<span class="ct-fg-purple" style="color:#7048e8">文字</span>',
  },
  {
    name: "文字色：粉",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "pink" },
    markup: '<span class="ct-fg-pink" style="color:#c2255c">文字</span>',
  },
  {
    name: "文字色：灰",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: "gray" },
    markup: '<span class="ct-fg-gray" style="color:#495057">文字</span>',
  },
  {
    name: "背景色：红",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "red" },
    markup: '<span class="ct-bg-red" style="background-color:#ffe3e3">文字</span>',
  },
  {
    name: "背景色：橙",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "orange" },
    markup: '<span class="ct-bg-orange" style="background-color:#ffe8cc">文字</span>',
  },
  {
    name: "背景色：黄",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "yellow" },
    markup: '<span class="ct-bg-yellow" style="background-color:#fff3bf">文字</span>',
  },
  {
    name: "背景色：绿",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "green" },
    markup: '<span class="ct-bg-green" style="background-color:#d3f9d8">文字</span>',
  },
  {
    name: "背景色：青",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "cyan" },
    markup: '<span class="ct-bg-cyan" style="background-color:#c5f6fa">文字</span>',
  },
  {
    name: "背景色：蓝",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "blue" },
    markup: '<span class="ct-bg-blue" style="background-color:#d0ebff">文字</span>',
  },
  {
    name: "背景色：紫",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "purple" },
    markup: '<span class="ct-bg-purple" style="background-color:#e5dbff">文字</span>',
  },
  {
    name: "背景色：粉",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "pink" },
    markup: '<span class="ct-bg-pink" style="background-color:#fcc2d7">文字</span>',
  },
  {
    name: "背景色：灰",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: "gray" },
    markup: '<span class="ct-bg-gray" style="background-color:#f1f3f5">文字</span>',
  },
];

const cases: ApplyCase[] = [
  {
    name: "对选区内的 HTML 特殊字符进行转义",
    doc: "a<b & c>d",
    selection: { from: 0, to: 9 },
    action: { kind: "set", target: "text", color: "red" },
    expected: {
      doc: '<span class="ct-fg-red" style="color:#d32f2f">a&lt;b &amp; c&gt;d</span>',
      replace: {
        from: 0,
        to: 9,
        text: '<span class="ct-fg-red" style="color:#d32f2f">a&lt;b &amp; c&gt;d</span>',
      },
      selection: {
        from: 0,
        to: '<span class="ct-fg-red" style="color:#d32f2f">a&lt;b &amp; c&gt;d</span>'.length,
      },
      notices: [],
    },
  },
  {
    name: "空选区不执行任何操作",
    doc: "普通文字",
    selection: { from: 2, to: 2 },
    action: { kind: "set", target: "text", color: "red" },
    expected: null,
  },
  {
    name: "反向选区不执行任何操作",
    doc: "普通文字",
    selection: { from: 3, to: 1 },
    action: { kind: "set", target: "text", color: "red" },
    expected: null,
  },
  {
    name: "越界选区不执行任何操作",
    doc: "普通文字",
    selection: { from: 0, to: 99 },
    action: { kind: "set", target: "text", color: "red" },
    expected: null,
  },
  {
    name: "无效的自定义色值不执行任何操作",
    doc: "普通文字",
    selection: { from: 0, to: 4 },
    action: { kind: "set", target: "text", color: { hex: "red" } },
    expected: null,
  },
  {
    name: "位数不足的自定义色值不执行任何操作",
    doc: "普通文字",
    selection: { from: 0, to: 4 },
    action: { kind: "set", target: "background", color: { hex: "#12345" } },
    expected: null,
  },
  {
    name: "空文档不执行任何操作",
    doc: "",
    selection: { from: 0, to: 0 },
    action: { kind: "set", target: "text", color: "red" },
    expected: null,
  },
];

const FG_RED_PLAIN = '<span class="ct-fg-red" style="color:#d32f2f">';
const FG_BLUE_PLAIN = '<span class="ct-fg-blue" style="color:#1971c2">';
const BG_YELLOW_PLAIN = '<span class="ct-bg-yellow" style="background-color:#fff3bf">';
const BOTH_RED_YELLOW = '<span class="ct-fg-red ct-bg-yellow" style="color:#d32f2f;background-color:#fff3bf">';
const BOTH_BLUE_YELLOW = '<span class="ct-fg-blue ct-bg-yellow" style="color:#1971c2;background-color:#fff3bf">';
const BOTH_RED_YELLOW_FROM_BG = BOTH_RED_YELLOW;
const BOTH_RED_GREEN = '<span class="ct-fg-red ct-bg-green" style="color:#d32f2f;background-color:#d3f9d8">';
const FG_CUSTOM = '<span class="ct-fg-custom" style="color:#123456">';
const BG_CUSTOM = '<span class="ct-bg-custom" style="background-color:#abcdef">';
const BOTH_CUSTOM_YELLOW = '<span class="ct-fg-custom ct-bg-yellow" style="color:#123456;background-color:#fff3bf">';
const BOTH_RED_CUSTOM = '<span class="ct-fg-red ct-bg-custom" style="color:#d32f2f;background-color:#abcdef">';
const BOTH_CUSTOM_CUSTOM = '<span class="ct-fg-custom ct-bg-custom" style="color:#112233;background-color:#abcdef">';

interface MergeCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  expectedDoc: string;
  expectedText: string;
  replaceFrom: number;
  replaceTo: number;
}

function innerSelection(doc: string, text: string): EditorSelection {
  const from = doc.indexOf(text);
  return { from, to: from + text.length };
}

function fullSelection(doc: string, text: string): EditorSelection {
  const from = doc.indexOf(text);
  return { from, to: from + text.length };
}

const mergeCases: MergeCase[] = [
  {
    name: "选区为已有文字色内容内部时，叠加背景色合并为一个 span",
    doc: `${FG_RED_PLAIN}文字</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BOTH_RED_YELLOW}文字</span>`,
    expectedText: `${BOTH_RED_YELLOW}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}文字</span>`.length,
  },
  {
    name: "选区覆盖整个已有 span 时，叠加背景色合并为一个 span",
    doc: `${FG_RED_PLAIN}文字</span>`,
    selection: fullSelection(`${FG_RED_PLAIN}文字</span>`, `${FG_RED_PLAIN}文字</span>`),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BOTH_RED_YELLOW}文字</span>`,
    expectedText: `${BOTH_RED_YELLOW}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}文字</span>`.length,
  },
  {
    name: "已有 span 位于文本中间时只替换该 span，不吞掉前后文字",
    doc: `前${FG_RED_PLAIN}文字</span>后`,
    selection: innerSelection(`前${FG_RED_PLAIN}文字</span>后`, "文字"),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `前${BOTH_RED_YELLOW}文字</span>后`,
    expectedText: `${BOTH_RED_YELLOW}文字</span>`,
    replaceFrom: 1,
    replaceTo: 1 + `${FG_RED_PLAIN}文字</span>`.length,
  },
  {
    name: "在已有背景色上叠加文字色，输出规范的文字色在前顺序",
    doc: `${BG_YELLOW_PLAIN}文字</span>`,
    selection: innerSelection(`${BG_YELLOW_PLAIN}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${BOTH_RED_YELLOW_FROM_BG}文字</span>`,
    expectedText: `${BOTH_RED_YELLOW_FROM_BG}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BG_YELLOW_PLAIN}文字</span>`.length,
  },
  {
    name: "对已有文字色更换文字色，替换而非嵌套",
    doc: `${FG_RED_PLAIN}文字</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${FG_BLUE_PLAIN}文字</span>`,
    expectedText: `${FG_BLUE_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}文字</span>`.length,
  },
  {
    name: "文字色与背景色同时存在时更换文字色，保留背景色",
    doc: `${BOTH_RED_YELLOW}文字</span>`,
    selection: innerSelection(`${BOTH_RED_YELLOW}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${BOTH_BLUE_YELLOW}文字</span>`,
    expectedText: `${BOTH_BLUE_YELLOW}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}文字</span>`.length,
  },
  {
    name: "文字色与背景色同时存在时更换背景色，保留文字色",
    doc: `${BOTH_RED_YELLOW}文字</span>`,
    selection: innerSelection(`${BOTH_RED_YELLOW}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: "green" },
    expectedDoc: `${BOTH_RED_GREEN}文字</span>`,
    expectedText: `${BOTH_RED_GREEN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}文字</span>`.length,
  },
  {
    name: "自定义文字色上叠加预设背景色，合并为一个 span",
    doc: `${FG_CUSTOM}文字</span>`,
    selection: innerSelection(`${FG_CUSTOM}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BOTH_CUSTOM_YELLOW}文字</span>`,
    expectedText: `${BOTH_CUSTOM_YELLOW}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_CUSTOM}文字</span>`.length,
  },
  {
    name: "自定义背景色上叠加预设文字色，合并为一个 span",
    doc: `${BG_CUSTOM}文字</span>`,
    selection: innerSelection(`${BG_CUSTOM}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${BOTH_RED_CUSTOM}文字</span>`,
    expectedText: `${BOTH_RED_CUSTOM}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BG_CUSTOM}文字</span>`.length,
  },
  {
    name: "预设文字色改为自定义文字色，替换而非嵌套",
    doc: `${FG_RED_PLAIN}文字</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: { hex: "#123456" } },
    expectedDoc: `${FG_CUSTOM}文字</span>`,
    expectedText: `${FG_CUSTOM}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}文字</span>`.length,
  },
  {
    name: "自定义文字色改为预设文字色，替换而非嵌套",
    doc: `${FG_CUSTOM}文字</span>`,
    selection: innerSelection(`${FG_CUSTOM}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${FG_BLUE_PLAIN}文字</span>`,
    expectedText: `${FG_BLUE_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_CUSTOM}文字</span>`.length,
  },
  {
    name: "文字色与背景色均为自定义时，合并为一个 span",
    doc: `${BG_CUSTOM}文字</span>`,
    selection: innerSelection(`${BG_CUSTOM}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: { hex: "#112233" } },
    expectedDoc: `${BOTH_CUSTOM_CUSTOM}文字</span>`,
    expectedText: `${BOTH_CUSTOM_CUSTOM}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BG_CUSTOM}文字</span>`.length,
  },
];

// 局部编辑与跨标签编辑由下面的「选区局部编辑与文档结构」用例覆盖。

const BOTH_GREEN_YELLOW = '<span class="ct-fg-green ct-bg-yellow" style="color:#2b8a3e;background-color:#fff3bf">';

const clearCases: MergeCase[] = [
  {
    name: "同时存在时清除文字色，保留背景色",
    doc: `${BOTH_RED_YELLOW}文字</span>`,
    selection: innerSelection(`${BOTH_RED_YELLOW}文字</span>`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: `${BG_YELLOW_PLAIN}文字</span>`,
    expectedText: `${BG_YELLOW_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}文字</span>`.length,
  },
  {
    name: "同时存在时清除背景色，保留文字色",
    doc: `${BOTH_RED_YELLOW}文字</span>`,
    selection: fullSelection(`${BOTH_RED_YELLOW}文字</span>`, `${BOTH_RED_YELLOW}文字</span>`),
    action: { kind: "clear", target: "background" },
    expectedDoc: `${FG_RED_PLAIN}文字</span>`,
    expectedText: `${FG_RED_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}文字</span>`.length,
  },
  {
    name: "清除唯一的文字色后移除整个 span，不留下空标签",
    doc: `${FG_RED_PLAIN}文字</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}文字</span>`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: "文字",
    expectedText: "文字",
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}文字</span>`.length,
  },
  {
    name: "清除唯一的背景色后移除整个 span，不留下空标签",
    doc: `${BG_YELLOW_PLAIN}文字</span>`,
    selection: innerSelection(`${BG_YELLOW_PLAIN}文字</span>`, "文字"),
    action: { kind: "clear", target: "background" },
    expectedDoc: "文字",
    expectedText: "文字",
    replaceFrom: 0,
    replaceTo: `${BG_YELLOW_PLAIN}文字</span>`.length,
  },
  {
    name: "span 位于文本中间时清除文字色，只替换该 span",
    doc: `前${BOTH_RED_YELLOW}文字</span>后`,
    selection: innerSelection(`前${BOTH_RED_YELLOW}文字</span>后`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: `前${BG_YELLOW_PLAIN}文字</span>后`,
    expectedText: `${BG_YELLOW_PLAIN}文字</span>`,
    replaceFrom: 1,
    replaceTo: 1 + `${BOTH_RED_YELLOW}文字</span>`.length,
  },
  {
    name: "自定义文字色与预设背景色同时存在时清除文字色，保留背景色",
    doc: `${BOTH_CUSTOM_YELLOW}文字</span>`,
    selection: innerSelection(`${BOTH_CUSTOM_YELLOW}文字</span>`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: `${BG_YELLOW_PLAIN}文字</span>`,
    expectedText: `${BG_YELLOW_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_CUSTOM_YELLOW}文字</span>`.length,
  },
  {
    name: "自定义背景色与预设文字色同时存在时清除背景色，保留文字色",
    doc: `${BOTH_RED_CUSTOM}文字</span>`,
    selection: innerSelection(`${BOTH_RED_CUSTOM}文字</span>`, "文字"),
    action: { kind: "clear", target: "background" },
    expectedDoc: `${FG_RED_PLAIN}文字</span>`,
    expectedText: `${FG_RED_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_CUSTOM}文字</span>`.length,
  },
];

const clearRejectedCases: ApplyCase[] = [
  {
    name: "对未着色的普通文字清除文字色不执行任何操作",
    doc: "普通文字",
    selection: { from: 0, to: 4 },
    action: { kind: "clear", target: "text" },
    expected: null,
  },
  {
    name: "对仅有文字色的 span 清除背景色不执行任何操作",
    doc: `${FG_RED_PLAIN}文字</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}文字</span>`, "文字"),
    action: { kind: "clear", target: "background" },
    expected: null,
  },
  {
    name: "对仅有背景色的 span 清除文字色不执行任何操作",
    doc: `${BG_YELLOW_PLAIN}文字</span>`,
    selection: innerSelection(`${BG_YELLOW_PLAIN}文字</span>`, "文字"),
    action: { kind: "clear", target: "text" },
    expected: null,
  },
];

const customSetCases: SetPresetCase[] = [
  {
    name: "自定义文字色：hex",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: { hex: "#123456" } },
    markup: '<span class="ct-fg-custom" style="color:#123456">文字</span>',
  },
  {
    name: "自定义背景色：hex",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "background", color: { hex: "#abcdef" } },
    markup: '<span class="ct-bg-custom" style="background-color:#abcdef">文字</span>',
  },
  {
    name: "三位自定义色补齐为六位小写",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: { hex: "#AbC" } },
    markup: '<span class="ct-fg-custom" style="color:#aabbcc">文字</span>',
  },
];

describe("applyColorAction 预设色", () => {
  it.each(setPresetCases)("$name", ({ doc, selection, action, markup }) => {
    expect(applyColorAction(doc, selection, action)).toEqual({
      doc: doc.slice(0, selection.from) + markup + doc.slice(selection.to),
      replace: { from: selection.from, to: selection.to, text: markup },
      selection: { from: selection.from, to: selection.from + markup.length },
      notices: [],
    });
  });
});

describe("applyColorAction 自定义色", () => {
  it.each(customSetCases)("$name", ({ doc, selection, action, markup }) => {
    expect(applyColorAction(doc, selection, action)).toEqual({
      doc: doc.slice(0, selection.from) + markup + doc.slice(selection.to),
      replace: { from: selection.from, to: selection.to, text: markup },
      selection: { from: selection.from, to: selection.from + markup.length },
      notices: [],
    });
  });
});

describe("applyColorAction 基础行为", () => {
  it.each(cases)("$name", ({ doc, selection, action, expected }) => {
    expect(applyColorAction(doc, selection, action)).toEqual(expected);
  });
});

describe("applyColorAction 合并与替换", () => {
  it.each(mergeCases)(
    "$name",
    ({ doc, selection, action, expectedDoc, expectedText, replaceFrom, replaceTo }) => {
      expect(applyColorAction(doc, selection, action)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text: expectedText },
        selection: { from: replaceFrom, to: replaceFrom + expectedText.length },
        notices: [],
      });
    },
  );

});

describe("applyColorAction 同色操作", () => {
  it("不重写已有 span 的属性顺序", () => {
    const doc =
      '<span class="note ct-fg-red" data-id="1" style="font-weight:bold;color:#d32f2f">文字</span>';
    expect(
      applyColorAction(doc, innerSelection(doc, "文字"), {
        kind: "set",
        target: "text",
        color: "red",
      }),
    ).toEqual({
      doc,
      replace: { from: 0, to: doc.length, text: doc },
      selection: { from: 0, to: doc.length },
      notices: [],
      changed: false,
    });
  });
});

describe("applyColorAction 清除", () => {
  it.each(clearCases)(
    "$name",
    ({ doc, selection, action, expectedDoc, expectedText, replaceFrom, replaceTo }) => {
      expect(applyColorAction(doc, selection, action)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text: expectedText },
        selection: { from: replaceFrom, to: replaceFrom + expectedText.length },
        notices: [],
      });
    },
  );

  it.each(clearRejectedCases)("$name", ({ doc, selection, action, expected }) => {
    expect(applyColorAction(doc, selection, action)).toEqual(expected);
  });
});

interface StructureCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  expectedDoc: string;
  expectedText: string;
  replaceFrom: number;
  replaceTo: number;
}

const structureCases: StructureCase[] = [
  {
    name: "选区位于已有文字色标签内部：只改选中部分，拆分为前/选中/后三段",
    doc: `${FG_RED_PLAIN}前半后半</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}前半后半</span>`, "半后"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${FG_RED_PLAIN}前</span>${FG_BLUE_PLAIN}半后</span>${FG_RED_PLAIN}半</span>`,
    expectedText: `${FG_RED_PLAIN}前</span>${FG_BLUE_PLAIN}半后</span>${FG_RED_PLAIN}半</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}前半后半</span>`.length,
  },
  {
    name: "选区位于已有文字色+背景色标签内部：局部清除文字色，保留背景色与前后片段",
    doc: `${BOTH_RED_YELLOW}前半后半</span>`,
    selection: innerSelection(`${BOTH_RED_YELLOW}前半后半</span>`, "半后"),
    action: { kind: "clear", target: "text" },
    expectedDoc: `${BOTH_RED_YELLOW}前</span>${BG_YELLOW_PLAIN}半后</span>${BOTH_RED_YELLOW}半</span>`,
    expectedText: `${BOTH_RED_YELLOW}前</span>${BG_YELLOW_PLAIN}半后</span>${BOTH_RED_YELLOW}半</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}前半后半</span>`.length,
  },
  {
    name: "局部改文字色时保留原背景色",
    doc: `${BOTH_RED_YELLOW}前半后半</span>`,
    selection: innerSelection(`${BOTH_RED_YELLOW}前半后半</span>`, "半后"),
    action: { kind: "set", target: "text", color: "green" },
    expectedDoc: `${BOTH_RED_YELLOW}前</span>${BOTH_GREEN_YELLOW}半后</span>${BOTH_RED_YELLOW}半</span>`,
    expectedText: `${BOTH_RED_YELLOW}前</span>${BOTH_GREEN_YELLOW}半后</span>${BOTH_RED_YELLOW}半</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}前半后半</span>`.length,
  },
  {
    name: "局部清除背景色时保留原文字色",
    doc: `${BOTH_RED_YELLOW}前半后半</span>`,
    selection: innerSelection(`${BOTH_RED_YELLOW}前半后半</span>`, "半后"),
    action: { kind: "clear", target: "background" },
    expectedDoc: `${BOTH_RED_YELLOW}前</span>${FG_RED_PLAIN}半后</span>${BOTH_RED_YELLOW}半</span>`,
    expectedText: `${BOTH_RED_YELLOW}前</span>${FG_RED_PLAIN}半后</span>${BOTH_RED_YELLOW}半</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}前半后半</span>`.length,
  },
  {
    name: "选区跨越多个已有标签：同属性片段合并、不同属性拆分，不产生嵌套",
    doc: `${FG_RED_PLAIN}甲</span>乙${BG_YELLOW_PLAIN}丙</span>`,
    selection: {
      from: 0,
      to: `${FG_RED_PLAIN}甲</span>乙${BG_YELLOW_PLAIN}丙</span>`.length,
    },
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${FG_BLUE_PLAIN}甲乙</span>${BOTH_BLUE_YELLOW}丙</span>`,
    expectedText: `${FG_BLUE_PLAIN}甲乙</span>${BOTH_BLUE_YELLOW}丙</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}甲</span>乙${BG_YELLOW_PLAIN}丙</span>`.length,
  },
  {
    name: "选区从已有标签内部跨到另一个标签内部：边界外围颜色保留，只有选中部分变化",
    doc: `${FG_RED_PLAIN}甲乙</span>丙${FG_RED_PLAIN}丁戊</span>`,
    selection: (() => {
      const doc = `${FG_RED_PLAIN}甲乙</span>丙${FG_RED_PLAIN}丁戊</span>`;
      return { from: doc.indexOf("乙"), to: doc.indexOf("丁") + 1 };
    })(),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${FG_RED_PLAIN}甲</span>${BOTH_RED_YELLOW}乙</span>${BG_YELLOW_PLAIN}丙</span>${BOTH_RED_YELLOW}丁</span>${FG_RED_PLAIN}戊</span>`,
    expectedText: `${FG_RED_PLAIN}甲</span>${BOTH_RED_YELLOW}乙</span>${BG_YELLOW_PLAIN}丙</span>${BOTH_RED_YELLOW}丁</span>${FG_RED_PLAIN}戊</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}甲乙</span>丙${FG_RED_PLAIN}丁戊</span>`.length,
  },
  {
    name: "跨标签清除后移除空属性标签，并把相邻同属性片段合并",
    doc: `${BOTH_RED_YELLOW}甲</span>${FG_RED_PLAIN}乙</span>`,
    selection: { from: 0, to: `${BOTH_RED_YELLOW}甲</span>${FG_RED_PLAIN}乙</span>`.length },
    action: { kind: "clear", target: "text" },
    expectedDoc: `${BG_YELLOW_PLAIN}甲</span>乙`,
    expectedText: `${BG_YELLOW_PLAIN}甲</span>乙`,
    replaceFrom: 0,
    replaceTo: `${BOTH_RED_YELLOW}甲</span>${FG_RED_PLAIN}乙</span>`.length,
  },
  {
    name: "跨段落选区按段落分别包裹，空行保持原样且不截断",
    doc: "第一行\n第二行\n\n第四行",
    selection: { from: 0, to: "第一行\n第二行\n\n第四行".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}第一行\n第二行</span>\n\n${FG_RED_PLAIN}第四行</span>`,
    expectedText: `${FG_RED_PLAIN}第一行\n第二行</span>\n\n${FG_RED_PLAIN}第四行</span>`,
    replaceFrom: 0,
    replaceTo: "第一行\n第二行\n\n第四行".length,
  },
  {
    name: "跨多个列表项：列表前缀保留在颜色标签之外",
    doc: "- 项目一\n- 项目二",
    selection: { from: 0, to: "- 项目一\n- 项目二".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `- ${FG_RED_PLAIN}项目一</span>\n- ${FG_RED_PLAIN}项目二</span>`,
    expectedText: `- ${FG_RED_PLAIN}项目一</span>\n- ${FG_RED_PLAIN}项目二</span>`,
    replaceFrom: 0,
    replaceTo: "- 项目一\n- 项目二".length,
  },
  {
    name: "有序列表前缀保留在颜色标签之外",
    doc: "1. 第一\n2. 第二",
    selection: { from: 0, to: "1. 第一\n2. 第二".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `1. ${FG_RED_PLAIN}第一</span>\n2. ${FG_RED_PLAIN}第二</span>`,
    expectedText: `1. ${FG_RED_PLAIN}第一</span>\n2. ${FG_RED_PLAIN}第二</span>`,
    replaceFrom: 0,
    replaceTo: "1. 第一\n2. 第二".length,
  },
  {
    name: "标题前缀 # 保留在颜色标签之外",
    doc: "# 标题",
    selection: { from: 0, to: 4 },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `# ${FG_RED_PLAIN}标题</span>`,
    expectedText: `# ${FG_RED_PLAIN}标题</span>`,
    replaceFrom: 0,
    replaceTo: 4,
  },
  {
    name: "只选中标题文字时前缀完全不受影响",
    doc: "## 标题文字",
    selection: innerSelection("## 标题文字", "标题"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `## ${FG_RED_PLAIN}标题</span>文字`,
    expectedText: `${FG_RED_PLAIN}标题</span>`,
    replaceFrom: 3,
    replaceTo: 5,
  },
  {
    name: "引用块前缀 > 保留在颜色标签之外",
    doc: "> 引用 内容",
    selection: { from: 0, to: "> 引用 内容".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `> ${FG_RED_PLAIN}引用 内容</span>`,
    expectedText: `> ${FG_RED_PLAIN}引用 内容</span>`,
    replaceFrom: 0,
    replaceTo: "> 引用 内容".length,
  },
  {
    name: "只选中引用文字时前缀完全不受影响",
    doc: "> 引用",
    selection: innerSelection("> 引用", "引用"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `> ${FG_RED_PLAIN}引用</span>`,
    expectedText: `${FG_RED_PLAIN}引用</span>`,
    replaceFrom: 2,
    replaceTo: 4,
  },
  {
    name: "表格：管道符与分隔行保留在颜色标签之外，每个单元格独立包裹",
    doc: "| 甲 | 乙 |\n|---|---|\n| 丙 | 丁 |",
    selection: { from: 0, to: "| 甲 | 乙 |\n|---|---|\n| 丙 | 丁 |".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `| ${FG_RED_PLAIN}甲</span> | ${FG_RED_PLAIN}乙</span> |\n|---|---|\n| ${FG_RED_PLAIN}丙</span> | ${FG_RED_PLAIN}丁</span> |`,
    expectedText: `| ${FG_RED_PLAIN}甲</span> | ${FG_RED_PLAIN}乙</span> |\n|---|---|\n| ${FG_RED_PLAIN}丙</span> | ${FG_RED_PLAIN}丁</span> |`,
    replaceFrom: 0,
    replaceTo: "| 甲 | 乙 |\n|---|---|\n| 丙 | 丁 |".length,
  },
  {
    name: "只选中表格单元格文字时管道符与空格不受影响",
    doc: "| 甲 | 乙 |",
    selection: innerSelection("| 甲 | 乙 |", "甲"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `| ${FG_RED_PLAIN}甲</span> | 乙 |`,
    expectedText: `${FG_RED_PLAIN}甲</span>`,
    replaceFrom: 2,
    replaceTo: 3,
  },
  {
    name: "选中整段已有 span 加前后普通文字时，所有选中文字叠加背景色且保留原文字色",
    doc: `前${FG_RED_PLAIN}文字</span>后`,
    selection: { from: 0, to: `前${FG_RED_PLAIN}文字</span>后`.length },
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BG_YELLOW_PLAIN}前</span>${BOTH_RED_YELLOW}文字</span>${BG_YELLOW_PLAIN}后</span>`,
    expectedText: `${BG_YELLOW_PLAIN}前</span>${BOTH_RED_YELLOW}文字</span>${BG_YELLOW_PLAIN}后</span>`,
    replaceFrom: 0,
    replaceTo: `前${FG_RED_PLAIN}文字</span>后`.length,
  },
  {
    name: "UTF-16 偏移：emoji 代理对按字符偏移正确处理",
    doc: "a中😀b",
    selection: { from: 2, to: 4 },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `a中${FG_RED_PLAIN}😀</span>b`,
    expectedText: `${FG_RED_PLAIN}😀</span>`,
    replaceFrom: 2,
    replaceTo: 4,
  },
  {
    name: "局部清除自定义文字色时拆分标签并保留背景色",
    doc: `${BOTH_CUSTOM_YELLOW}前半后半</span>`,
    selection: innerSelection(`${BOTH_CUSTOM_YELLOW}前半后半</span>`, "半后"),
    action: { kind: "clear", target: "text" },
    expectedDoc: `${BOTH_CUSTOM_YELLOW}前</span>${BG_YELLOW_PLAIN}半后</span>${BOTH_CUSTOM_YELLOW}半</span>`,
    expectedText: `${BOTH_CUSTOM_YELLOW}前</span>${BG_YELLOW_PLAIN}半后</span>${BOTH_CUSTOM_YELLOW}半</span>`,
    replaceFrom: 0,
    replaceTo: `${BOTH_CUSTOM_YELLOW}前半后半</span>`.length,
  },
  {
    name: "相邻的相同自定义色片段合并为一个 span",
    doc: `${FG_CUSTOM}甲</span>${FG_CUSTOM}乙</span>`,
    selection: { from: 0, to: `${FG_CUSTOM}甲</span>${FG_CUSTOM}乙</span>`.length },
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BOTH_CUSTOM_YELLOW}甲乙</span>`,
    expectedText: `${BOTH_CUSTOM_YELLOW}甲乙</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_CUSTOM}甲</span>${FG_CUSTOM}乙</span>`.length,
  },
  {
    name: "自定义色跨段落时每段独立包裹",
    doc: "甲\n\n乙",
    selection: { from: 0, to: "甲\n\n乙".length },
    action: { kind: "set", target: "text", color: { hex: "#123456" } },
    expectedDoc: `${FG_CUSTOM}甲</span>\n\n${FG_CUSTOM}乙</span>`,
    expectedText: `${FG_CUSTOM}甲</span>\n\n${FG_CUSTOM}乙</span>`,
    replaceFrom: 0,
    replaceTo: "甲\n\n乙".length,
  },
];

const structureRejectedCases: ApplyCase[] = [
  {
    name: "选区只包含空行空白时不做任何操作",
    doc: "甲\n \n乙",
    selection: { from: 1, to: 3 },
    action: { kind: "set", target: "text", color: "red" },
    expected: null,
  },
  {
    name: "多行普通文字中清除不存在的文字色不做任何操作",
    doc: "甲\n乙",
    selection: { from: 0, to: 3 },
    action: { kind: "clear", target: "text" },
    expected: null,
  },
  {
    name: "只选中换行符时不做任何操作",
    doc: "甲\n乙",
    selection: { from: 1, to: 2 },
    action: { kind: "set", target: "text", color: "red" },
    expected: null,
  },
];

describe("applyColorAction 选区局部编辑与文档结构", () => {
  it.each(structureCases)(
    "$name",
    ({ doc, selection, action, expectedDoc, expectedText, replaceFrom, replaceTo }) => {
      expect(applyColorAction(doc, selection, action)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text: expectedText },
        selection: { from: replaceFrom, to: replaceFrom + expectedText.length },
        notices: [],
      });
    },
  );

  it.each(structureRejectedCases)("$name", ({ doc, selection, action, expected }) => {
    expect(applyColorAction(doc, selection, action)).toEqual(expected);
  });
});

interface ExclusionCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  colorable: boolean;
}

function textSelection(doc: string, text: string, occurrence = 0): EditorSelection {
  let from = -1;
  let cursor = 0;
  for (let i = 0; i <= occurrence; i++) {
    from = doc.indexOf(text, cursor);
    cursor = from + text.length;
  }
  return { from, to: from + text.length };
}

const FENCED_CODE_DOC = "前面\n```\n代码内容\n```\n后面";
const UNCLOSED_FENCED_CODE_DOC = "前面\n```\n代码内容";
const TILDE_FENCED_CODE_DOC = "前面\n~~~\n代码内容\n~~~\n后面";
const DISPLAY_MATH_DOC = "前面\n$$\nx + y\n$$\n后面";
const FRONTMATTER_DOC = "---\ntitle: 测试标题\n---\n正文内容";

const exclusionCases: ExclusionCase[] = [
  {
    name: "普通文字可以上色",
    doc: "普通文字",
    selection: { from: 0, to: 4 },
    colorable: true,
  },
  {
    name: "空选区不可上色",
    doc: "普通文字",
    selection: { from: 2, to: 2 },
    colorable: false,
  },
  {
    name: "反选区不可上色",
    doc: "普通文字",
    selection: { from: 3, to: 1 },
    colorable: false,
  },
  {
    name: "越界选区不可上色",
    doc: "普通文字",
    selection: { from: 0, to: 99 },
    colorable: false,
  },
  {
    name: "选区完全位于围栏代码块内不可上色",
    doc: FENCED_CODE_DOC,
    selection: textSelection(FENCED_CODE_DOC, "代码内容"),
    colorable: false,
  },
  {
    name: "选区仅覆盖代码块围栏也不可上色",
    doc: FENCED_CODE_DOC,
    selection: textSelection(FENCED_CODE_DOC, "```"),
    colorable: false,
  },
  {
    name: "跨出代码块的选区保守地不可上色",
    doc: FENCED_CODE_DOC,
    selection: { from: 0, to: FENCED_CODE_DOC.length },
    colorable: false,
  },
  {
    name: "未闭合的围栏代码块延伸到文档尾，内部不可上色",
    doc: UNCLOSED_FENCED_CODE_DOC,
    selection: textSelection(UNCLOSED_FENCED_CODE_DOC, "代码内容"),
    colorable: false,
  },
  {
    name: "波浪线围栏代码块内部不可上色",
    doc: TILDE_FENCED_CODE_DOC,
    selection: textSelection(TILDE_FENCED_CODE_DOC, "代码内容"),
    colorable: false,
  },
  {
    name: "选区完全位于行内代码内不可上色",
    doc: "前面`代码`后面",
    selection: textSelection("前面`代码`后面", "代码"),
    colorable: false,
  },
  {
    name: "包含行内代码但跨出其中的选区仍可上色",
    doc: "前面`代码`后面",
    selection: { from: 0, to: "前面`代码`后面".length },
    colorable: true,
  },
  {
    name: "选区完全位于数学块内不可上色",
    doc: DISPLAY_MATH_DOC,
    selection: textSelection(DISPLAY_MATH_DOC, "x + y"),
    colorable: false,
  },
  {
    name: "选区完整包含数学块并延伸出外部时可以上色（由 notices 提示）",
    doc: DISPLAY_MATH_DOC,
    selection: { from: 0, to: DISPLAY_MATH_DOC.length },
    colorable: true,
  },
  {
    name: "选区从数学块内部延伸到外部时保守地不可上色",
    doc: DISPLAY_MATH_DOC,
    selection: {
      from: DISPLAY_MATH_DOC.indexOf("x + y"),
      to: DISPLAY_MATH_DOC.length,
    },
    colorable: false,
  },
  {
    name: "选区完全位于行内公式内可以上色（由 notices 提示）",
    doc: "前面$x$后面",
    selection: textSelection("前面$x$后面", "x"),
    colorable: true,
  },
  {
    name: "四空格缩进代码块内部不可上色",
    doc: "    代码内容",
    selection: textSelection("    代码内容", "代码内容"),
    colorable: false,
  },
  {
    name: "空行之后的四空格缩进代码块不可上色",
    doc: "前面\n\n    代码内容\n后面",
    selection: textSelection("前面\n\n    代码内容\n后面", "代码内容"),
    colorable: false,
  },
  {
    name: "Tab 缩进代码块不可上色",
    doc: "前面\n\n\t代码内容\n后面",
    selection: textSelection("前面\n\n\t代码内容\n后面", "代码内容"),
    colorable: false,
  },
  {
    name: "跨出四空格缩进代码块的选区保守地不可上色",
    doc: "前面\n\n    代码内容\n后面",
    selection: { from: 0, to: "前面\n\n    代码内容\n后面".length },
    colorable: false,
  },
  {
    name: "段落后的缩进行属于段落续行，可以上色",
    doc: "段落\n    续行",
    selection: textSelection("段落\n    续行", "续行"),
    colorable: true,
  },
  {
    name: "没有空行分隔时 Tab 缩进行属于段落续行，可以上色",
    doc: "段落\n\t续行",
    selection: textSelection("段落\n\t续行", "续行"),
    colorable: true,
  },
  {
    name: "列表项的缩进续行不会被误判为代码块",
    doc: "- 项目一\n    续行",
    selection: textSelection("- 项目一\n    续行", "续行"),
    colorable: true,
  },
  {
    name: "空行之后列表项内相对缩进不足四列的续行仍不是代码块",
    doc: "- 项目一\n\n    续行",
    selection: textSelection("- 项目一\n\n    续行", "续行"),
    colorable: true,
  },
  {
    name: "列表项内相对缩进达到四列时是代码块",
    doc: "- 项目一\n\n      代码",
    selection: textSelection("- 项目一\n\n      代码", "代码"),
    colorable: false,
  },
  {
    name: "标题之后无需空行即可开始缩进代码块",
    doc: "# 标题\n    代码",
    selection: textSelection("# 标题\n    代码", "代码"),
    colorable: false,
  },
  {
    name: "缩进代码块内的列表符号不会被当作列表结构",
    doc: "     - 代码中的列表符号",
    selection: textSelection("     - 代码中的列表符号", "- 代码中的列表符号"),
    colorable: false,
  },
  {
    name: "选区完全位于 frontmatter 内不可上色",
    doc: FRONTMATTER_DOC,
    selection: textSelection(FRONTMATTER_DOC, "测试标题"),
    colorable: false,
  },
  {
    name: "frontmatter 之后的正文可以上色",
    doc: FRONTMATTER_DOC,
    selection: textSelection(FRONTMATTER_DOC, "正文内容"),
    colorable: true,
  },
  {
    name: "frontmatter 分隔线的后半段也属于排除区",
    doc: FRONTMATTER_DOC,
    selection: textSelection(FRONTMATTER_DOC, "---", 1),
    colorable: false,
  },
];

const richTextCases: StructureCase[] = [
  {
    name: "粗体 Markdown 转换为 <b> 标签",
    doc: "**粗体**",
    selection: { from: 0, to: "**粗体**".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}<b>粗体</b></span>`,
    expectedText: `${FG_RED_PLAIN}<b>粗体</b></span>`,
    replaceFrom: 0,
    replaceTo: "**粗体**".length,
  },
  {
    name: "斜体 Markdown 转换为 <i> 标签",
    doc: "*斜体*",
    selection: { from: 0, to: "*斜体*".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}<i>斜体</i></span>`,
    expectedText: `${FG_RED_PLAIN}<i>斜体</i></span>`,
    replaceFrom: 0,
    replaceTo: "*斜体*".length,
  },
  {
    name: "粗斜体 Markdown 转换为 <b><i> 嵌套标签",
    doc: "***粗斜体***",
    selection: { from: 0, to: "***粗斜体***".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}<b><i>粗斜体</i></b></span>`,
    expectedText: `${FG_RED_PLAIN}<b><i>粗斜体</i></b></span>`,
    replaceFrom: 0,
    replaceTo: "***粗斜体***".length,
  },
  {
    name: "嵌套的粗体与斜体组合正确转换",
    doc: "**粗 *斜* 体**",
    selection: { from: 0, to: "**粗 *斜* 体**".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}<b>粗 <i>斜</i> 体</b></span>`,
    expectedText: `${FG_RED_PLAIN}<b>粗 <i>斜</i> 体</b></span>`,
    replaceFrom: 0,
    replaceTo: "**粗 *斜* 体**".length,
  },
  {
    name: "只选中粗体文字而不含 Markdown 标记时不生成标签",
    doc: "**粗体**",
    selection: innerSelection("**粗体**", "粗体"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `**${FG_RED_PLAIN}粗体</span>**`,
    expectedText: `${FG_RED_PLAIN}粗体</span>`,
    replaceFrom: 2,
    replaceTo: 4,
  },
  {
    name: "粗体区域内的 HTML 特殊字符仍然正确转义",
    doc: "**a<b**",
    selection: { from: 0, to: "**a<b**".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}<b>a&lt;b</b></span>`,
    expectedText: `${FG_RED_PLAIN}<b>a&lt;b</b></span>`,
    replaceFrom: 0,
    replaceTo: "**a<b**".length,
  },
  {
    name: "背景色同样保留粗体视觉",
    doc: "**粗**",
    selection: { from: 0, to: "**粗**".length },
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BG_YELLOW_PLAIN}<b>粗</b></span>`,
    expectedText: `${BG_YELLOW_PLAIN}<b>粗</b></span>`,
    replaceFrom: 0,
    replaceTo: "**粗**".length,
  },
  {
    name: "已有颜色标签内部的 <b> 标签在改色时原样保留",
    doc: `${FG_RED_PLAIN}<b>粗体</b></span>`,
    selection: innerSelection(`${FG_RED_PLAIN}<b>粗体</b></span>`, "粗体"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `<b>${FG_BLUE_PLAIN}粗体</span></b>`,
    expectedText: `<b>${FG_BLUE_PLAIN}粗体</span></b>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}<b>粗体</b></span>`.length,
  },
];

describe("applyColorAction 富文本兼容", () => {
  it.each(richTextCases)(
    "$name",
    ({ doc, selection, action, expectedDoc, expectedText, replaceFrom, replaceTo }) => {
      expect(applyColorAction(doc, selection, action)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text: expectedText },
        selection: { from: replaceFrom, to: replaceFrom + expectedText.length },
        notices: [],
      });
    },
  );
});

interface NoticesCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  expectedDoc: string;
  expectedText: string;
  replaceFrom: number;
  replaceTo: number;
  notices: ColorActionResult["notices"];
}

const noticesCases: NoticesCase[] = [
  {
    name: "选区含有行内公式时允许上色并提示 math",
    doc: "前$x$后",
    selection: { from: 0, to: "前$x$后".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}前$x$后</span>`,
    expectedText: `${FG_RED_PLAIN}前$x$后</span>`,
    replaceFrom: 0,
    replaceTo: "前$x$后".length,
    notices: ["math"],
  },
  {
    name: "选区完全位于行内公式内时允许上色并提示 math",
    doc: "前面$x$后面",
    selection: textSelection("前面$x$后面", "x"),
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `前面$${FG_RED_PLAIN}x</span>$后面`,
    expectedText: `${FG_RED_PLAIN}x</span>`,
    replaceFrom: 3,
    replaceTo: 4,
    notices: ["math"],
  },
  {
    name: "选区完整包含数学块时允许上色并提示 math",
    doc: DISPLAY_MATH_DOC,
    selection: { from: 0, to: DISPLAY_MATH_DOC.length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}${DISPLAY_MATH_DOC}</span>`,
    expectedText: `${FG_RED_PLAIN}${DISPLAY_MATH_DOC}</span>`,
    replaceFrom: 0,
    replaceTo: DISPLAY_MATH_DOC.length,
    notices: ["math"],
  },
  {
    name: "选区含有双链时允许上色并提示 wikilink",
    doc: "前[[链接]]后",
    selection: { from: 0, to: "前[[链接]]后".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}前[[链接]]后</span>`,
    expectedText: `${FG_RED_PLAIN}前[[链接]]后</span>`,
    replaceFrom: 0,
    replaceTo: "前[[链接]]后".length,
    notices: ["wikilink"],
  },
  {
    name: "选区含有行内代码时允许上色并提示 inline-code",
    doc: "前`代码`后",
    selection: { from: 0, to: "前`代码`后".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}前\`代码\`后</span>`,
    expectedText: `${FG_RED_PLAIN}前\`代码\`后</span>`,
    replaceFrom: 0,
    replaceTo: "前`代码`后".length,
    notices: ["inline-code"],
  },
  {
    name: "同时含有公式、双链与行内代码时按固定顺序去重提示",
    doc: "`码` $x$ [[链]]",
    selection: { from: 0, to: "`码` $x$ [[链]]".length },
    action: { kind: "set", target: "text", color: "red" },
    expectedDoc: `${FG_RED_PLAIN}\`码\` $x$ [[链]]</span>`,
    expectedText: `${FG_RED_PLAIN}\`码\` $x$ [[链]]</span>`,
    replaceFrom: 0,
    replaceTo: "`码` $x$ [[链]]".length,
    notices: ["math", "wikilink", "inline-code"],
  },
  {
    name: "多处行内代码只提示一次 inline-code",
    doc: "`甲` 与 `乙`",
    selection: { from: 0, to: "`甲` 与 `乙`".length },
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `${BG_YELLOW_PLAIN}\`甲\` 与 \`乙\`</span>`,
    expectedText: `${BG_YELLOW_PLAIN}\`甲\` 与 \`乙\`</span>`,
    replaceFrom: 0,
    replaceTo: "`甲` 与 `乙`".length,
    notices: ["inline-code"],
  },
  {
    name: "清除颜色时不产生失效语法提示",
    doc: `${FG_RED_PLAIN}前\`代码\`后</span>`,
    selection: innerSelection(`${FG_RED_PLAIN}前\`代码\`后</span>`, "前`代码`后"),
    action: { kind: "clear", target: "text" },
    expectedDoc: "前`代码`后",
    expectedText: "前`代码`后",
    replaceFrom: 0,
    replaceTo: `${FG_RED_PLAIN}前\`代码\`后</span>`.length,
    notices: [],
  },
];

describe("applyColorAction 失效语法提示", () => {
  it.each(noticesCases)(
    "$name",
    ({
      doc,
      selection,
      action,
      expectedDoc,
      expectedText,
      replaceFrom,
      replaceTo,
      notices,
    }) => {
      expect(applyColorAction(doc, selection, action)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text: expectedText },
        selection: { from: replaceFrom, to: replaceFrom + expectedText.length },
        notices,
      });
    },
  );
});

const LEGACY_FG_RED = '<span style="color:red">';
const LEGACY_BOTH = '<span style="color:red;background-color:yellow">';
const LEGACY_FONT_RED = '<font color="red">';

const legacyCases: StructureCase[] = [
  {
    name: "旧式 span 文字色改色时替换旧标记而不是嵌套",
    doc: `${LEGACY_FG_RED}文字</span>`,
    selection: innerSelection(`${LEGACY_FG_RED}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${FG_BLUE_PLAIN}文字</span>`,
    expectedText: `${FG_BLUE_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_FG_RED}文字</span>`.length,
  },
  {
    name: "旧式 span 文字色上叠加背景色时保留原文字色",
    doc: `${LEGACY_FG_RED}文字</span>`,
    selection: innerSelection(`${LEGACY_FG_RED}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `<span class="ct-bg-yellow" style="color:red;background-color:#fff3bf">文字</span>`,
    expectedText: `<span class="ct-bg-yellow" style="color:red;background-color:#fff3bf">文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_FG_RED}文字</span>`.length,
  },
  {
    name: "旧式 span 双属性上更换文字色时保留旧背景色",
    doc: `${LEGACY_BOTH}文字</span>`,
    selection: innerSelection(`${LEGACY_BOTH}文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `<span class="ct-fg-blue" style="color:#1971c2;background-color:yellow">文字</span>`,
    expectedText: `<span class="ct-fg-blue" style="color:#1971c2;background-color:yellow">文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_BOTH}文字</span>`.length,
  },
  {
    name: "旧式 span 双属性上更换背景色时保留旧文字色",
    doc: `${LEGACY_BOTH}文字</span>`,
    selection: innerSelection(`${LEGACY_BOTH}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: "green" },
    expectedDoc: `<span class="ct-bg-green" style="color:red;background-color:#d3f9d8">文字</span>`,
    expectedText: `<span class="ct-bg-green" style="color:red;background-color:#d3f9d8">文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_BOTH}文字</span>`.length,
  },
  {
    name: "清除旧式 span 的文字色时移除整个旧标记",
    doc: `${LEGACY_FG_RED}文字</span>`,
    selection: innerSelection(`${LEGACY_FG_RED}文字</span>`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: "文字",
    expectedText: "文字",
    replaceFrom: 0,
    replaceTo: `${LEGACY_FG_RED}文字</span>`.length,
  },
  {
    name: "清除旧式 span 的文字色时保留背景色",
    doc: `${LEGACY_BOTH}文字</span>`,
    selection: innerSelection(`${LEGACY_BOTH}文字</span>`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: `<span style="background-color:yellow">文字</span>`,
    expectedText: `<span style="background-color:yellow">文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_BOTH}文字</span>`.length,
  },
  {
    name: "清除旧式 span 的背景色时保留文字色",
    doc: `${LEGACY_BOTH}文字</span>`,
    selection: innerSelection(`${LEGACY_BOTH}文字</span>`, "文字"),
    action: { kind: "clear", target: "background" },
    expectedDoc: `<span style="color:red">文字</span>`,
    expectedText: `<span style="color:red">文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_BOTH}文字</span>`.length,
  },
  {
    name: "旧式 font 标记改色时转换为标准 span",
    doc: `${LEGACY_FONT_RED}文字</font>`,
    selection: innerSelection(`${LEGACY_FONT_RED}文字</font>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `${FG_BLUE_PLAIN}文字</span>`,
    expectedText: `${FG_BLUE_PLAIN}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_FONT_RED}文字</font>`.length,
  },
  {
    name: "清除旧式 font 标记的文字色时移除整个标记",
    doc: `${LEGACY_FONT_RED}文字</font>`,
    selection: innerSelection(`${LEGACY_FONT_RED}文字</font>`, "文字"),
    action: { kind: "clear", target: "text" },
    expectedDoc: "文字",
    expectedText: "文字",
    replaceFrom: 0,
    replaceTo: `${LEGACY_FONT_RED}文字</font>`.length,
  },
  {
    name: "旧标记的其他属性在改色后保留",
    doc: `<span style="color:red;font-weight:bold">文字</span>`,
    selection: innerSelection(`<span style="color:red;font-weight:bold">文字</span>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `<span class="ct-fg-blue" style="color:#1971c2;font-weight:bold">文字</span>`,
    expectedText: `<span class="ct-fg-blue" style="color:#1971c2;font-weight:bold">文字</span>`,
    replaceFrom: 0,
    replaceTo: `<span style="color:red;font-weight:bold">文字</span>`.length,
  },
  {
    name: "旧式 font 的其他属性在改色后保留",
    doc: `<font color="red" size="3">文字</font>`,
    selection: innerSelection(`<font color="red" size="3">文字</font>`, "文字"),
    action: { kind: "set", target: "text", color: "blue" },
    expectedDoc: `<span class="ct-fg-blue" size="3" style="color:#1971c2">文字</span>`,
    expectedText: `<span class="ct-fg-blue" size="3" style="color:#1971c2">文字</span>`,
    replaceFrom: 0,
    replaceTo: `<font color="red" size="3">文字</font>`.length,
  },
  {
    name: "旧式 span 内部的局部编辑同样拆分为三段",
    doc: `${LEGACY_FG_RED}前半后半</span>`,
    selection: innerSelection(`${LEGACY_FG_RED}前半后半</span>`, "半后"),
    action: { kind: "set", target: "background", color: "yellow" },
    expectedDoc: `<span style="color:red">前</span><span class="ct-bg-yellow" style="color:red;background-color:#fff3bf">半后</span><span style="color:red">半</span>`,
    expectedText: `<span style="color:red">前</span><span class="ct-bg-yellow" style="color:red;background-color:#fff3bf">半后</span><span style="color:red">半</span>`,
    replaceFrom: 0,
    replaceTo: `${LEGACY_FG_RED}前半后半</span>`.length,
  },
];

describe("applyColorAction 旧标记兼容", () => {
  it.each(legacyCases)(
    "$name",
    ({ doc, selection, action, expectedDoc, expectedText, replaceFrom, replaceTo }) => {
      expect(applyColorAction(doc, selection, action)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text: expectedText },
        selection: { from: replaceFrom, to: replaceFrom + expectedText.length },
        notices: [],
      });
    },
  );
});

describe("不可编辑区域排除", () => {
  it.each(exclusionCases)("$name", ({ doc, selection, colorable }) => {
    expect(isSelectionColorable(doc, selection)).toBe(colorable);
    const result = applyColorAction(doc, selection, {
      kind: "set",
      target: "text",
      color: "red",
    });
    if (colorable) {
      expect(result).not.toBeNull();
    } else {
      expect(result).toBeNull();
    }
  });

  it("在代码块内清除颜色也不执行任何操作", () => {
    const doc = `${FENCED_CODE_DOC}`;
    expect(
      applyColorAction(doc, textSelection(doc, "代码内容"), {
        kind: "clear",
        target: "text",
      }),
    ).toBeNull();
  });
});
