import { describe, expect, it } from "vitest";
import { applyColorAction, isSelectionColorable } from "./applyColorAction";
import type { ColorAction, ColorActionResult, EditorSelection } from "./types";

const FG_RED = '<span class="ct-fg-red" style="color:#d32f2f">';
const BG_YELLOW = '<span class="ct-bg-yellow" style="background-color:#fff3bf">';

interface BoundaryCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  expected: ColorActionResult | null;
}

const setTextRed: ColorAction = { kind: "set", target: "text", color: "red" };

const boundaryCases: BoundaryCase[] = [
  {
    name: "文档末尾的选区可以正常上色",
    doc: "开头\n结尾文字",
    selection: { from: 3, to: 7 },
    action: setTextRed,
    expected: {
      doc: `开头\n${FG_RED}结尾文字</span>`,
      replace: { from: 3, to: 7, text: `${FG_RED}结尾文字</span>` },
      selection: { from: 3, to: 3 + `${FG_RED}结尾文字</span>`.length },
      notices: [],
    },
  },
  {
    name: "整篇单段文档选区可以正常上色",
    doc: "整篇文档",
    selection: { from: 0, to: 4 },
    action: setTextRed,
    expected: {
      doc: `${FG_RED}整篇文档</span>`,
      replace: { from: 0, to: 4, text: `${FG_RED}整篇文档</span>` },
      selection: { from: 0, to: `${FG_RED}整篇文档</span>`.length },
      notices: [],
    },
  },
  {
    name: "整篇多段文档选区按段落包裹，空行留在标签外",
    doc: "甲\n\n乙\n丙",
    selection: { from: 0, to: 6 },
    action: setTextRed,
    expected: {
      doc: `${FG_RED}甲</span>\n\n${FG_RED}乙\n丙</span>`,
      replace: {
        from: 0,
        to: 6,
        text: `${FG_RED}甲</span>\n\n${FG_RED}乙\n丙</span>`,
      },
      selection: {
        from: 0,
        to: `${FG_RED}甲</span>\n\n${FG_RED}乙\n丙</span>`.length,
      },
      notices: [],
    },
  },
  {
    name: "选区包含文档末尾换行时换行保留在标签之外",
    doc: "结尾\n",
    selection: { from: 0, to: 3 },
    action: setTextRed,
    expected: {
      doc: `${FG_RED}结尾</span>\n`,
      replace: { from: 0, to: 3, text: `${FG_RED}结尾</span>\n` },
      selection: { from: 0, to: `${FG_RED}结尾</span>\n`.length },
      notices: [],
    },
  },
  {
    name: "只选中文档末尾换行时不做任何操作",
    doc: "结尾\n",
    selection: { from: 2, to: 3 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "中文与 emoji 混排时整篇选区偏移正确",
    doc: "a中😀b🙂c",
    selection: { from: 0, to: 8 },
    action: setTextRed,
    expected: {
      doc: `${FG_RED}a中😀b🙂c</span>`,
      replace: { from: 0, to: 8, text: `${FG_RED}a中😀b🙂c</span>` },
      selection: { from: 0, to: `${FG_RED}a中😀b🙂c</span>`.length },
      notices: [],
    },
  },
  {
    name: "文档末尾的 emoji 选区可以正常上色",
    doc: "文字🙂",
    selection: { from: 2, to: 4 },
    action: setTextRed,
    expected: {
      doc: `文字${FG_RED}🙂</span>`,
      replace: { from: 2, to: 4, text: `${FG_RED}🙂</span>` },
      selection: { from: 2, to: 2 + `${FG_RED}🙂</span>`.length },
      notices: [],
    },
  },
  {
    name: "中文与 emoji 混排的清除操作偏移正确",
    doc: `${FG_RED}前😀后</span>`,
    selection: { from: FG_RED.length, to: `${FG_RED}前😀后</span>`.length - "</span>".length },
    action: { kind: "clear", target: "text" },
    expected: {
      doc: "前😀后",
      replace: { from: 0, to: `${FG_RED}前😀后</span>`.length, text: "前😀后" },
      selection: { from: 0, to: 4 },
      notices: [],
    },
  },
  {
    name: "单字符文档可以正常上色",
    doc: "字",
    selection: { from: 0, to: 1 },
    action: setTextRed,
    expected: {
      doc: `${FG_RED}字</span>`,
      replace: { from: 0, to: 1, text: `${FG_RED}字</span>` },
      selection: { from: 0, to: `${FG_RED}字</span>`.length },
      notices: [],
    },
  },
  {
    name: "空文档的空选区不做任何操作",
    doc: "",
    selection: { from: 0, to: 0 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "空文档的越界选区不做任何操作",
    doc: "",
    selection: { from: 0, to: 1 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "文档开头处的空选区不做任何操作",
    doc: "文字",
    selection: { from: 0, to: 0 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "文档末尾处的空选区不做任何操作",
    doc: "文字",
    selection: { from: 2, to: 2 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "负偏移选区不做任何操作",
    doc: "文字",
    selection: { from: -1, to: 1 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "超出文档长度的选区不做任何操作",
    doc: "文字",
    selection: { from: 0, to: 3 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "非整数偏移选区不做任何操作",
    doc: "文字",
    selection: { from: 0.5, to: 2 },
    action: setTextRed,
    expected: null,
  },
  {
    name: "背景色同样适用于边界选区",
    doc: "甲乙",
    selection: { from: 1, to: 2 },
    action: { kind: "set", target: "background", color: "yellow" },
    expected: {
      doc: `甲${BG_YELLOW}乙</span>`,
      replace: { from: 1, to: 2, text: `${BG_YELLOW}乙</span>` },
      selection: { from: 1, to: 1 + `${BG_YELLOW}乙</span>`.length },
      notices: [],
    },
  },
];

describe("applyColorAction 边界行为", () => {
  it.each(boundaryCases)("$name", ({ doc, selection, action, expected }) => {
    expect(applyColorAction(doc, selection, action)).toEqual(expected);
  });
});

interface ColorableCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  colorable: boolean;
}

const colorableCases: ColorableCase[] = [
  { name: "空文档不可上色", doc: "", selection: { from: 0, to: 0 }, colorable: false },
  { name: "空文档越界选区不可上色", doc: "", selection: { from: 0, to: 1 }, colorable: false },
  { name: "文档末尾选区可上色", doc: "文字", selection: { from: 1, to: 2 }, colorable: true },
  { name: "整篇文档选区可上色", doc: "甲\n\n乙", selection: { from: 0, to: 4 }, colorable: true },
  {
    name: "中文与 emoji 混排选区可上色",
    doc: "a中😀b🙂c",
    selection: { from: 0, to: 8 },
    colorable: true,
  },
  {
    name: "只选中末尾换行不可上色",
    doc: "文字\n",
    selection: { from: 2, to: 3 },
    colorable: false,
  },
  { name: "负偏移选区不可上色", doc: "文字", selection: { from: -1, to: 2 }, colorable: false },
  { name: "越界选区不可上色", doc: "文字", selection: { from: 0, to: 3 }, colorable: false },
];

describe("isSelectionColorable 边界行为", () => {
  it.each(colorableCases)("$name", ({ doc, selection, colorable }) => {
    expect(isSelectionColorable(doc, selection)).toBe(colorable);
  });
});

interface SingleReplaceCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
}

const singleReplaceCases: SingleReplaceCase[] = [
  {
    name: "跨多段上色只返回一个连续替换范围",
    doc: "第一段\n第二段\n\n第三段",
    selection: { from: 0, to: 12 },
    action: setTextRed,
  },
  {
    name: "跨多个已有标签上色只返回一个连续替换范围",
    doc: `${FG_RED}甲</span>乙${BG_YELLOW}丙</span>`,
    selection: { from: 0, to: `${FG_RED}甲</span>乙${BG_YELLOW}丙</span>`.length },
    action: { kind: "set", target: "text", color: "blue" },
  },
  {
    name: "整篇文档上色只返回一个连续替换范围",
    doc: "# 标题\n\n- 甲\n- 乙\n\n| 丙 | 丁 |\n|---|---|",
    selection: {
      from: 0,
      to: "# 标题\n\n- 甲\n- 乙\n\n| 丙 | 丁 |\n|---|---|".length,
    },
    action: setTextRed,
  },
  {
    name: "跨多个已有标签清除只返回一个连续替换范围",
    doc: `${FG_RED}甲</span>${BG_YELLOW}乙</span>${FG_RED}丙</span>`,
    selection: {
      from: 0,
      to: `${FG_RED}甲</span>${BG_YELLOW}乙</span>${FG_RED}丙</span>`.length,
    },
    action: { kind: "clear", target: "text" },
  },
];

describe("单次撤销契约：一次操作只产生一个连续替换", () => {
  it.each(singleReplaceCases)(
    "$name",
    ({ doc, selection, action }) => {
      const result = applyColorAction(doc, selection, action);
      expect(result).not.toBeNull();
      if (result === null) {
        return;
      }

      // 引擎必须把全部改动合并为一个连续范围；UI 层只需一次 replaceRange。
      expect(result.replace.from).toBeLessThanOrEqual(selection.from);
      expect(result.replace.to).toBeGreaterThanOrEqual(selection.to);
      expect(result.replace.to).toBeGreaterThan(result.replace.from);

      // 用该范围重建文档必须与引擎返回的完整文档一致。
      expect(doc.slice(0, result.replace.from) + result.replace.text + doc.slice(result.replace.to)).toBe(
        result.doc,
      );

      // 操作后的选区必须落在替换文本内部，便于编辑器继续定位。
      expect(result.selection.from).toBeGreaterThanOrEqual(result.replace.from);
      expect(result.selection.to).toBeLessThanOrEqual(
        result.replace.from + result.replace.text.length,
      );
    },
  );
});
