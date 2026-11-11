import { describe, expect, it } from "vitest";
import { inspectSelection } from "./inspectSelection";
import type { EditorSelection } from "./types";

const FG_RED = '<span class="ct-fg-red" style="color:#d32f2f">';
const FG_BLUE = '<span class="ct-fg-blue" style="color:#1971c2">';
const BG_YELLOW = '<span class="ct-bg-yellow" style="background-color:#fff3bf">';
const BOTH_RED_YELLOW =
  '<span class="ct-fg-red ct-bg-yellow" style="color:#d32f2f;background-color:#fff3bf">';
const FG_CUSTOM = '<span class="ct-fg-custom" style="color:#123456">';
const BG_CUSTOM = '<span class="ct-bg-custom" style="background-color:#abcdef">';
const BOTH_CUSTOM_YELLOW =
  '<span class="ct-fg-custom ct-bg-yellow" style="color:#123456;background-color:#fff3bf">';

const NONE = { kind: "none" };
const UNKNOWN = { kind: "unknown" };
const MIXED = { kind: "mixed" };

interface InspectCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  text: unknown;
  background: unknown;
}

function selectAll(doc: string): EditorSelection {
  return { from: 0, to: doc.length };
}

function select(doc: string, text: string): EditorSelection {
  const from = doc.indexOf(text);
  return { from, to: from + text.length };
}

const cases: InspectCase[] = [
  {
    name: "普通文字：文字色与背景色均为无",
    doc: "普通文字",
    selection: selectAll("普通文字"),
    text: NONE,
    background: NONE,
  },
  {
    name: "选区位于预设文字色内部",
    doc: `${FG_RED}文字</span>`,
    selection: select(`${FG_RED}文字</span>`, "文字"),
    text: { kind: "preset", name: "red" },
    background: NONE,
  },
  {
    name: "选区覆盖整个预设文字色标签",
    doc: `前${FG_RED}文字</span>后`,
    selection: select(`前${FG_RED}文字</span>后`, `${FG_RED}文字</span>`),
    text: { kind: "preset", name: "red" },
    background: NONE,
  },
  {
    name: "预设背景色",
    doc: `${BG_YELLOW}文字</span>`,
    selection: selectAll(`${BG_YELLOW}文字</span>`),
    text: NONE,
    background: { kind: "preset", name: "yellow" },
  },
  {
    name: "文字色与背景色同时存在",
    doc: `${BOTH_RED_YELLOW}文字</span>`,
    selection: select(`${BOTH_RED_YELLOW}文字</span>`, "文字"),
    text: { kind: "preset", name: "red" },
    background: { kind: "preset", name: "yellow" },
  },
  {
    name: "自定义文字色",
    doc: `${FG_CUSTOM}文字</span>`,
    selection: selectAll(`${FG_CUSTOM}文字</span>`),
    text: { kind: "custom", hex: "#123456" },
    background: NONE,
  },
  {
    name: "自定义背景色",
    doc: `${BG_CUSTOM}文字</span>`,
    selection: selectAll(`${BG_CUSTOM}文字</span>`),
    text: NONE,
    background: { kind: "custom", hex: "#abcdef" },
  },
  {
    name: "自定义文字色与预设背景色",
    doc: `${BOTH_CUSTOM_YELLOW}文字</span>`,
    selection: selectAll(`${BOTH_CUSTOM_YELLOW}文字</span>`),
    text: { kind: "custom", hex: "#123456" },
    background: { kind: "preset", name: "yellow" },
  },
  {
    name: "选区同时覆盖彩色文字与普通文字：文字色为混合",
    doc: `普通${FG_RED}文字</span>`,
    selection: selectAll(`普通${FG_RED}文字</span>`),
    text: MIXED,
    background: NONE,
  },
  {
    name: "选区跨越两个相同颜色的标签：仍为该预设色",
    doc: `${FG_RED}甲</span>${FG_RED}乙</span>`,
    selection: selectAll(`${FG_RED}甲</span>${FG_RED}乙</span>`),
    text: { kind: "preset", name: "red" },
    background: NONE,
  },
  {
    name: "选区跨越两个不同颜色的标签：文字色为混合",
    doc: `${FG_RED}甲</span>${FG_BLUE}乙</span>`,
    selection: selectAll(`${FG_RED}甲</span>${FG_BLUE}乙</span>`),
    text: MIXED,
    background: NONE,
  },
  {
    name: "选区同时覆盖背景色与普通文字：背景色为混合",
    doc: `${BG_YELLOW}甲</span>乙`,
    selection: selectAll(`${BG_YELLOW}甲</span>乙`),
    text: NONE,
    background: MIXED,
  },
  {
    name: "标签之外的普通文字不受其他标签影响",
    doc: `${FG_RED}甲</span>乙`,
    selection: select(`${FG_RED}甲</span>乙`, "乙"),
    text: NONE,
    background: NONE,
  },
  {
    name: "空选区返回无颜色",
    doc: `${FG_RED}文字</span>`,
    selection: { from: 4, to: 4 },
    text: NONE,
    background: NONE,
  },
  {
    name: "无效选区返回未知状态",
    doc: `${FG_RED}文字</span>`,
    selection: { from: 5, to: 3 },
    text: UNKNOWN,
    background: UNKNOWN,
  },
  {
    name: "无效的自定义色值返回未知状态",
    doc: '<span class="ct-fg-custom" style="color:red">文字</span>',
    selection: select('<span class="ct-fg-custom" style="color:red">文字</span>', "文字"),
    text: UNKNOWN,
    background: NONE,
  },
];

describe("inspectSelection", () => {
  it.each(cases)("$name", ({ doc, selection, text, background }) => {
    expect(inspectSelection(doc, selection)).toEqual({ text, background });
  });
});
