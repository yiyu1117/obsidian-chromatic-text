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

const cases: ApplyCase[] = [
  {
    name: "为单行普通文字应用预设红色",
    doc: "这是一段普通文字",
    selection: { from: 2, to: 6 },
    action: { kind: "set", target: "text", color: "red" },
    expected: {
      doc: '这是<span class="ct-fg-red" style="color:#d32f2f">一段普通</span>文字',
      replace: {
        from: 2,
        to: 6,
        text: '<span class="ct-fg-red" style="color:#d32f2f">一段普通</span>',
      },
      selection: {
        from: 2,
        to: 2 + '<span class="ct-fg-red" style="color:#d32f2f">一段普通</span>'.length,
      },
      notices: [],
    },
  },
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
];

describe("applyColorAction", () => {
  it.each(cases)("$name", ({ doc, selection, action, expected }) => {
    expect(applyColorAction(doc, selection, action)).toEqual(expected);
  });
});
