import { describe, expect, it } from "vitest";
import { applyColorAction } from "./applyColorAction";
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
