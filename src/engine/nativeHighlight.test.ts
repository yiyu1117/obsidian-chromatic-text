import { describe, expect, it } from "vitest";
import type { NativeHighlightColor } from "../nativeHighlight";
import { PRESET_PALETTE } from "../palette";
import { applyColorAction, isSelectionColorable } from "./applyColorAction";
import { inspectSelection } from "./inspectSelection";
import type {
  ColorAction,
  ColorActionOptions,
  EditorSelection,
  NoticeKind,
} from "./types";

const NATIVE_ON: ColorActionOptions = { nativeHighlights: true };
const NATIVE_OFF: ColorActionOptions = { nativeHighlights: false };

const FG_RED = '<span class="ct-fg-red" style="color:#d32f2f">';
const BG_RED = '<span class="ct-bg-red" style="background-color:#ffe3e3">';
const BG_BLUE = '<span class="ct-bg-blue" style="background-color:#d0ebff">';
const BOTH_RED_RED =
  '<span class="ct-fg-red ct-bg-red" style="color:#d32f2f;background-color:#ffe3e3">';
const BOTH_RED_YELLOW =
  '<span class="ct-fg-red ct-bg-yellow" style="color:#d32f2f;background-color:#fff3bf">';
const BOTH_CUSTOM_BLUE =
  '<span class="ct-fg-custom ct-bg-blue" style="color:#123456;background-color:#d0ebff">';
const BOTH_CUSTOM_YELLOW =
  '<span class="ct-fg-custom ct-bg-yellow" style="color:#123456;background-color:#fff3bf">';
const FG_CUSTOM = '<span class="ct-fg-custom" style="color:#123456">';

const NATIVE_RED_TEXT = "==🔴文字==";
const NATIVE_DEFAULT_TEXT = "==文字==";
const NATIVE_RED_ABC = "==🔴甲乙丙==";

interface ApplyCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  options: ColorActionOptions;
  expectedDoc: string;
  text: string;
  replaceFrom: number;
  replaceTo: number;
  notices: NoticeKind[];
  changed?: boolean;
}

function fullSelection(doc: string): EditorSelection {
  return { from: 0, to: doc.length };
}

function innerSelection(doc: string, text: string): EditorSelection {
  const from = doc.indexOf(text);
  return { from, to: from + text.length };
}

const applyCases: ApplyCase[] = [
  {
    name: "新版：原生红背景",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: "==🔴文字==",
    text: "==🔴文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：原生橙背景",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "orange" } },
    options: NATIVE_ON,
    expectedDoc: "==🟠文字==",
    text: "==🟠文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：原生黄背景",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡文字==",
    text: "==🟡文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：原生绿背景",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "green" } },
    options: NATIVE_ON,
    expectedDoc: "==🟢文字==",
    text: "==🟢文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：原生蓝背景",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc: "==🔵文字==",
    text: "==🔵文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：原生紫背景",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "purple" } },
    options: NATIVE_ON,
    expectedDoc: "==🟣文字==",
    text: "==🟣文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：默认高亮写裸 ==",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "default" } },
    options: NATIVE_ON,
    expectedDoc: "==文字==",
    text: "==文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "旧版：默认高亮仍写裸 ==",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "default" } },
    options: NATIVE_OFF,
    expectedDoc: "==文字==",
    text: "==文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "旧版：原生红退回红色 span",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_OFF,
    expectedDoc: `${BG_RED}文字</span>`,
    text: `${BG_RED}文字</span>`,
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "旧版：原生蓝退回蓝色 span",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_OFF,
    expectedDoc: `${BG_BLUE}文字</span>`,
    text: `${BG_BLUE}文字</span>`,
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：预设背景红也写原生",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: "red" },
    options: NATIVE_ON,
    expectedDoc: "==🔴文字==",
    text: "==🔴文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：预设背景黄也写原生",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: "yellow" },
    options: NATIVE_ON,
    expectedDoc: "==🟡文字==",
    text: "==🟡文字==",
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：青色背景仍写 span",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: "cyan" },
    options: NATIVE_ON,
    expectedDoc: '<span class="ct-bg-cyan" style="background-color:#c5f6fa">文字</span>',
    text: '<span class="ct-bg-cyan" style="background-color:#c5f6fa">文字</span>',
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：灰色背景仍写 span",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: "gray" },
    options: NATIVE_ON,
    expectedDoc: '<span class="ct-bg-gray" style="background-color:#f1f3f5">文字</span>',
    text: '<span class="ct-bg-gray" style="background-color:#f1f3f5">文字</span>',
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "新版：自定义背景仍写 span",
    doc: "文字",
    selection: fullSelection("文字"),
    action: { kind: "set", target: "background", color: { hex: "#abcdef" } },
    options: NATIVE_ON,
    expectedDoc: '<span class="ct-bg-custom" style="background-color:#abcdef">文字</span>',
    text: '<span class="ct-bg-custom" style="background-color:#abcdef">文字</span>',
    replaceFrom: 0,
    replaceTo: 2,
    notices: [],
  },
  {
    name: "原生红背景上设置文字色：整段退回 span 背景",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_RED}文字</span>`,
    text: `${BOTH_RED_RED}文字</span>`,
    replaceFrom: 0,
    replaceTo: NATIVE_RED_TEXT.length,
    notices: [],
  },
  {
    name: "默认高亮上设置文字色：退回黄色 span 背景",
    doc: NATIVE_DEFAULT_TEXT,
    selection: innerSelection(NATIVE_DEFAULT_TEXT, "文字"),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_YELLOW}文字</span>`,
    text: `${BOTH_RED_YELLOW}文字</span>`,
    replaceFrom: 0,
    replaceTo: NATIVE_DEFAULT_TEXT.length,
    notices: [],
  },
  {
    name: "已有文字色上设置原生红：合并为 span 背景",
    doc: `${FG_RED}文字</span>`,
    selection: innerSelection(`${FG_RED}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_RED}文字</span>`,
    text: `${BOTH_RED_RED}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_RED}文字</span>`.length,
    notices: [],
  },
  {
    name: "自定义文字色上设置原生蓝：合并为 span 背景",
    doc: `${FG_CUSTOM}文字</span>`,
    selection: innerSelection(`${FG_CUSTOM}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_CUSTOM_BLUE}文字</span>`,
    text: `${BOTH_CUSTOM_BLUE}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_CUSTOM}文字</span>`.length,
    notices: [],
  },
  {
    name: "默认高亮上设置文字色且已有自定义文字色",
    doc: `${FG_CUSTOM}文字</span>`,
    selection: innerSelection(`${FG_CUSTOM}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "default" } },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_CUSTOM_YELLOW}文字</span>`,
    text: `${BOTH_CUSTOM_YELLOW}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${FG_CUSTOM}文字</span>`.length,
    notices: [],
  },
  {
    name: "原生红改为原生蓝：替换而不是叠加",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc: "==🔵文字==",
    text: "==🔵文字==",
    replaceFrom: 0,
    replaceTo: NATIVE_RED_TEXT.length,
    notices: [],
  },
  {
    name: "方形 emoji 同色操作保留原标记",
    doc: "==🟥文字==",
    selection: innerSelection("==🟥文字==", "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: "==🟥文字==",
    text: "==🟥文字==",
    replaceFrom: 0,
    replaceTo: "==🟥文字==".length,
    notices: [],
    changed: false,
  },
  {
    name: "原生红同色操作保持原形式",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: NATIVE_RED_TEXT,
    text: NATIVE_RED_TEXT,
    replaceFrom: 0,
    replaceTo: NATIVE_RED_TEXT.length,
    notices: [],
    changed: false,
  },
  {
    name: "预设背景红作用于原生红：保留原生形式",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    action: { kind: "set", target: "background", color: "red" },
    options: NATIVE_ON,
    expectedDoc: NATIVE_RED_TEXT,
    text: NATIVE_RED_TEXT,
    replaceFrom: 0,
    replaceTo: NATIVE_RED_TEXT.length,
    notices: [],
    changed: false,
  },
  {
    name: "原生红同语义作用于 span 红：保留 span 形式",
    doc: `${BG_RED}文字</span>`,
    selection: innerSelection(`${BG_RED}文字</span>`, "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: `${BG_RED}文字</span>`,
    text: `${BG_RED}文字</span>`,
    replaceFrom: 0,
    replaceTo: `${BG_RED}文字</span>`.length,
    notices: [],
    changed: false,
  },
  {
    name: "清除原生红背景",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    action: { kind: "clear", target: "background" },
    options: NATIVE_ON,
    expectedDoc: "文字",
    text: "文字",
    replaceFrom: 0,
    replaceTo: NATIVE_RED_TEXT.length,
    notices: [],
  },
  {
    name: "清除默认高亮",
    doc: NATIVE_DEFAULT_TEXT,
    selection: innerSelection(NATIVE_DEFAULT_TEXT, "文字"),
    action: { kind: "clear", target: "background" },
    options: NATIVE_ON,
    expectedDoc: "文字",
    text: "文字",
    replaceFrom: 0,
    replaceTo: NATIVE_DEFAULT_TEXT.length,
    notices: [],
  },
  {
    name: "原生局部改为另一种原生色：相邻原生分隔符改用 span 避免 ====",
    doc: NATIVE_RED_ABC,
    selection: innerSelection(NATIVE_RED_ABC, "乙"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc:
      `==🔴甲==${BG_BLUE}乙</span>==🔴丙==`,
    text: `==🔴甲==${BG_BLUE}乙</span>==🔴丙==`,
    replaceFrom: 0,
    replaceTo: NATIVE_RED_ABC.length,
    notices: [],
  },
  {
    name: "紧跟在原生高亮后的文字改用 span 避免 ====",
    doc: "==🔴甲==乙",
    selection: { from: "==🔴甲==".length, to: "==🔴甲==乙".length },
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc: `==🔴甲==${BG_BLUE}乙</span>`,
    text: `${BG_BLUE}乙</span>`,
    replaceFrom: "==🔴甲==".length,
    replaceTo: "==🔴甲==乙".length,
    notices: [],
  },
  {
    name: "紧挨在原生高亮前的文字改用 span 避免 ====",
    doc: "甲==🔴乙==",
    selection: { from: 0, to: 1 },
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc: `${BG_BLUE}甲</span>==🔴乙==`,
    text: `${BG_BLUE}甲</span>`,
    replaceFrom: 0,
    replaceTo: 1,
    notices: [],
  },
  {
    name: "原生局部清除背景：拆分为三段",
    doc: NATIVE_RED_ABC,
    selection: innerSelection(NATIVE_RED_ABC, "乙"),
    action: { kind: "clear", target: "background" },
    options: NATIVE_ON,
    expectedDoc: "==🔴甲==乙==🔴丙==",
    text: "==🔴甲==乙==🔴丙==",
    replaceFrom: 0,
    replaceTo: NATIVE_RED_ABC.length,
    notices: [],
  },
  {
    name: "原生局部设置文字色：只影响选中部分",
    doc: NATIVE_RED_ABC,
    selection: innerSelection(NATIVE_RED_ABC, "乙"),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `==🔴甲==${BOTH_RED_RED}乙</span>==🔴丙==`,
    text: `==🔴甲==${BOTH_RED_RED}乙</span>==🔴丙==`,
    replaceFrom: 0,
    replaceTo: NATIVE_RED_ABC.length,
    notices: [],
  },
  {
    name: "跨原生与普通文字设置同一原生色：合并为一段",
    doc: "甲==🔴乙==丙",
    selection: fullSelection("甲==🔴乙==丙"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "blue" } },
    options: NATIVE_ON,
    expectedDoc: "==🔵甲乙丙==",
    text: "==🔵甲乙丙==",
    replaceFrom: 0,
    replaceTo: "甲==🔴乙==丙".length,
    notices: [],
  },
  {
    name: "多行选区按行生成独立原生高亮",
    doc: "甲\n乙",
    selection: fullSelection("甲\n乙"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡甲==\n==🟡乙==",
    text: "==🟡甲==\n==🟡乙==",
    replaceFrom: 0,
    replaceTo: 3,
    notices: [],
  },
  {
    name: "跨空行选区按段落生成独立原生高亮",
    doc: "甲\n\n乙",
    selection: fullSelection("甲\n\n乙"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡甲==\n\n==🟡乙==",
    text: "==🟡甲==\n\n==🟡乙==",
    replaceFrom: 0,
    replaceTo: 4,
    notices: [],
  },
  {
    name: "已有跨行原生高亮同色操作保持原形式",
    doc: "==🔴甲\n乙==",
    selection: fullSelection("==🔴甲\n乙=="),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: "==🔴甲\n乙==",
    text: "==🔴甲\n乙==",
    replaceFrom: 0,
    replaceTo: "==🔴甲\n乙==".length,
    notices: [],
    changed: false,
  },
  {
    name: "相邻同色原生高亮同色操作不合并重写",
    doc: "==🔴甲====🔴乙==",
    selection: fullSelection("==🔴甲====🔴乙=="),
    action: { kind: "set", target: "background", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
    expectedDoc: "==🔴甲====🔴乙==",
    text: "==🔴甲====🔴乙==",
    replaceFrom: 0,
    replaceTo: "==🔴甲====🔴乙==".length,
    notices: [],
    changed: false,
  },
  {
    name: "原生背景内部保留 Markdown 粗体",
    doc: "**粗体**",
    selection: fullSelection("**粗体**"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡**粗体**==",
    text: "==🟡**粗体**==",
    replaceFrom: 0,
    replaceTo: "**粗体**".length,
    notices: [],
  },
  {
    name: "原生背景内部保留 Markdown 斜体",
    doc: "*斜体*",
    selection: fullSelection("*斜体*"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡*斜体*==",
    text: "==🟡*斜体*==",
    replaceFrom: 0,
    replaceTo: "*斜体*".length,
    notices: [],
  },
  {
    name: "原生高亮转 span 时把粗体转换为 b 标签",
    doc: "==🟡**粗体**==",
    selection: fullSelection("==🟡**粗体**=="),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_YELLOW}<b>粗体</b></span>`,
    text: `${BOTH_RED_YELLOW}<b>粗体</b></span>`,
    replaceFrom: 0,
    replaceTo: "==🟡**粗体**==".length,
    notices: [],
  },
  {
    name: "原生高亮转 span 时把斜体转换为 i 标签",
    doc: "==🟡*斜体*==",
    selection: fullSelection("==🟡*斜体*=="),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_YELLOW}<i>斜体</i></span>`,
    text: `${BOTH_RED_YELLOW}<i>斜体</i></span>`,
    replaceFrom: 0,
    replaceTo: "==🟡*斜体*==".length,
    notices: [],
  },
  {
    name: "原生彩色高亮改为默认高亮",
    doc: "==🔴文字==",
    selection: innerSelection("==🔴文字==", "文字"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "default" } },
    options: NATIVE_ON,
    expectedDoc: "==文字==",
    text: "==文字==",
    replaceFrom: 0,
    replaceTo: "==🔴文字==".length,
    notices: [],
  },
  {
    name: "纯原生背景不产生公式提示",
    doc: "前$x$后",
    selection: fullSelection("前$x$后"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡前$x$后==",
    text: "==🟡前$x$后==",
    replaceFrom: 0,
    replaceTo: "前$x$后".length,
    notices: [],
  },
  {
    name: "纯原生背景不产生双链提示",
    doc: "前[[链]]后",
    selection: fullSelection("前[[链]]后"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡前[[链]]后==",
    text: "==🟡前[[链]]后==",
    replaceFrom: 0,
    replaceTo: "前[[链]]后".length,
    notices: [],
  },
  {
    name: "纯原生背景不产生行内代码提示",
    doc: "前`代码`后",
    selection: fullSelection("前`代码`后"),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
    expectedDoc: "==🟡前`代码`后==",
    text: "==🟡前`代码`后==",
    replaceFrom: 0,
    replaceTo: "前`代码`后".length,
    notices: [],
  },
  {
    name: "原生高亮转 span 时保留公式提示",
    doc: "==🟡前$x$后==",
    selection: fullSelection("==🟡前$x$后=="),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_YELLOW}前$x$后</span>`,
    text: `${BOTH_RED_YELLOW}前$x$后</span>`,
    replaceFrom: 0,
    replaceTo: "==🟡前$x$后==".length,
    notices: ["math"],
  },
  {
    name: "原生高亮转 span 时保留行内代码提示",
    doc: "==🟡前`代码`后==",
    selection: fullSelection("==🟡前`代码`后=="),
    action: { kind: "set", target: "text", color: "red" },
    options: NATIVE_ON,
    expectedDoc: `${BOTH_RED_YELLOW}前\`代码\`后</span>`,
    text: `${BOTH_RED_YELLOW}前\`代码\`后</span>`,
    replaceFrom: 0,
    replaceTo: "==🟡前`代码`后==".length,
    notices: ["inline-code"],
  },
];

const rejectedCases: Array<{
  name: string;
  doc: string;
  selection: EditorSelection;
  action: ColorAction;
  options: ColorActionOptions;
}> = [
  {
    name: "文字目标传入原生值返回不可操作",
    doc: "文字",
    selection: { from: 0, to: 2 },
    action: { kind: "set", target: "text", color: { kind: "native", name: "red" } },
    options: NATIVE_ON,
  },
  {
    name: "==<span> 混合结构不可操作",
    doc: '==<span style="color:red">文字</span>==',
    selection: fullSelection('==<span style="color:red">文字</span>=='),
    action: { kind: "set", target: "background", color: { kind: "native", name: "yellow" } },
    options: NATIVE_ON,
  },
  {
    name: "原生高亮上清除不存在的文字色不操作",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    action: { kind: "clear", target: "text" },
    options: NATIVE_ON,
  },
];

const unmanageableDoc = '==<span style="color:red">文字</span>==';

describe("applyColorAction 原生高亮", () => {
  it.each(applyCases)(
    "$name",
    ({
      doc,
      selection,
      action,
      options,
      expectedDoc,
      text,
      replaceFrom,
      replaceTo,
      notices,
      changed,
    }) => {
      expect(applyColorAction(doc, selection, action, options)).toEqual({
        doc: expectedDoc,
        replace: { from: replaceFrom, to: replaceTo, text },
        selection: { from: replaceFrom, to: replaceFrom + text.length },
        notices,
        ...(changed === undefined ? {} : { changed }),
      });
    },
  );

  it.each(rejectedCases)("$name", ({ doc, selection, action, options }) => {
    expect(applyColorAction(doc, selection, action, options)).toBeNull();
  });
});

interface InspectCase {
  name: string;
  doc: string;
  selection: EditorSelection;
  text: unknown;
  background: unknown;
}

const NONE = { kind: "none" };
const UNKNOWN = { kind: "unknown" };

const inspectCases: InspectCase[] = [
  {
    name: "裸 == 识别为默认高亮",
    doc: NATIVE_DEFAULT_TEXT,
    selection: innerSelection(NATIVE_DEFAULT_TEXT, "文字"),
    text: NONE,
    background: { kind: "native", name: "default" },
  },
  {
    name: "彩色原生高亮识别为对应颜色",
    doc: NATIVE_RED_TEXT,
    selection: innerSelection(NATIVE_RED_TEXT, "文字"),
    text: NONE,
    background: { kind: "native", name: "red" },
  },
  {
    name: "方形 emoji 兼容识别",
    doc: "==🟥文字==",
    selection: innerSelection("==🟥文字==", "文字"),
    text: NONE,
    background: { kind: "native", name: "red" },
  },
  {
    name: "整段选择包含标记时仍识别原生颜色",
    doc: NATIVE_RED_TEXT,
    selection: fullSelection(NATIVE_RED_TEXT),
    text: NONE,
    background: { kind: "native", name: "red" },
  },
  {
    name: "原生红与 span 红混用视为同色",
    doc: `==🔴甲==${BG_RED}乙</span>`,
    selection: fullSelection(`==🔴甲==${BG_RED}乙</span>`),
    text: NONE,
    background: { kind: "native", name: "red" },
  },
  {
    name: "span 红与原生红混用视为同色",
    doc: `${BG_RED}甲</span>==🔴乙==`,
    selection: fullSelection(`${BG_RED}甲</span>==🔴乙==`),
    text: NONE,
    background: { kind: "preset", name: "red" },
  },
  {
    name: "不同原生颜色混合返回未知",
    doc: "==🔴甲====🔵乙==",
    selection: fullSelection("==🔴甲====🔵乙=="),
    text: NONE,
    background: UNKNOWN,
  },
  {
    name: "原生与普通文字混合返回未知",
    doc: "==🔴甲==乙",
    selection: fullSelection("==🔴甲==乙"),
    text: NONE,
    background: UNKNOWN,
  },
  {
    name: "原生高亮内部的局部选择仍识别颜色",
    doc: NATIVE_RED_ABC,
    selection: innerSelection(NATIVE_RED_ABC, "乙"),
    text: NONE,
    background: { kind: "native", name: "red" },
  },
  {
    name: "==<span> 混合结构返回未知",
    doc: unmanageableDoc,
    selection: fullSelection(unmanageableDoc),
    text: UNKNOWN,
    background: UNKNOWN,
  },
  {
    name: "转义 ==",
    doc: "\\==🔴文字==",
    selection: innerSelection("\\==🔴文字==", "文字"),
    text: NONE,
    background: NONE,
  },
  {
    name: "行内代码中的 == 不被识别",
    doc: "`==🔴文字==`",
    selection: innerSelection("`==🔴文字==`", "==🔴文字=="),
    text: NONE,
    background: NONE,
  },
  {
    name: "代码块中的 == 不被识别",
    doc: "```\n==🔴文字==\n```",
    selection: innerSelection("```\n==🔴文字==\n```", "==🔴文字=="),
    text: NONE,
    background: NONE,
  },
  {
    name: "HTML span 内部的 == 不被识别",
    doc: '<span class="note">==🔴文字==</span>',
    selection: innerSelection('<span class="note">==🔴文字==</span>', "==🔴文字=="),
    text: NONE,
    background: NONE,
  },
  {
    name: "数学块中的 == 不被识别",
    doc: "$$\n==🔴文字==\n$$",
    selection: innerSelection("$$\n==🔴文字==\n$$", "==🔴文字=="),
    text: NONE,
    background: NONE,
  },
  {
    name: "行内公式中的 == 不被识别",
    doc: "前$==🔴文字==$后",
    selection: innerSelection("前$==🔴文字==$后", "==🔴文字=="),
    text: NONE,
    background: NONE,
  },
  {
    name: "frontmatter 中的 == 不被识别",
    doc: "---\n==🔴文字==\n---\n正文",
    selection: innerSelection("---\n==🔴文字==\n---\n正文", "==🔴文字=="),
    text: NONE,
    background: NONE,
  },
];

describe("inspectSelection 原生高亮", () => {
  it.each(inspectCases)("$name", ({ doc, selection, text, background }) => {
    expect(inspectSelection(doc, selection)).toEqual({ text, background });
  });
});

describe("原生高亮的选区可编辑性", () => {
  it("原生内容可以继续上色", () => {
    expect(isSelectionColorable(NATIVE_RED_TEXT, innerSelection(NATIVE_RED_TEXT, "文字"))).toBe(
      true,
    );
  });

  it("只选中原生标记不可上色", () => {
    expect(isSelectionColorable(NATIVE_RED_TEXT, { from: 0, to: 4 })).toBe(false);
  });

  it("==<span> 混合结构不可上色", () => {
    expect(isSelectionColorable(unmanageableDoc, fullSelection(unmanageableDoc))).toBe(false);
  });
});

const NATIVE_COLOR_CASES: ReadonlyArray<{
  name: Exclude<NativeHighlightColor, "default">;
  emoji: string;
}> = [
  { name: "red", emoji: "🔴" },
  { name: "orange", emoji: "🟠" },
  { name: "yellow", emoji: "🟡" },
  { name: "green", emoji: "🟢" },
  { name: "blue", emoji: "🔵" },
  { name: "purple", emoji: "🟣" },
];

describe("原生六色的改色、清除与文字色叠加", () => {
  it.each(NATIVE_COLOR_CASES)("$name：改色", ({ name, emoji }) => {
    const doc = "==🔴文字==";
    const expected = `==${emoji}文字==`;
    expect(
      applyColorAction(
        doc,
        { from: 4, to: 6 },
        { kind: "set", target: "background", color: { kind: "native", name } },
        NATIVE_ON,
      ),
    ).toEqual({
      doc: expected,
      replace: { from: 0, to: doc.length, text: expected },
      selection: { from: 0, to: expected.length },
      notices: [],
      ...(name === "red" ? { changed: false } : {}),
    });
  });

  it.each(NATIVE_COLOR_CASES)("$name：清除原生背景", ({ emoji }) => {
    const doc = `==${emoji}文字==`;
    expect(
      applyColorAction(
        doc,
        { from: 4, to: 6 },
        { kind: "clear", target: "background" },
        NATIVE_ON,
      ),
    ).toEqual({
      doc: "文字",
      replace: { from: 0, to: doc.length, text: "文字" },
      selection: { from: 0, to: 2 },
      notices: [],
    });
  });

  it.each(NATIVE_COLOR_CASES)("$name：叠加文字色退回 span", ({ name }) => {
    const doc = `${FG_RED}文字</span>`;
    const expected = `<span class="ct-fg-red ct-bg-${name}" style="color:#d32f2f;background-color:${PRESET_PALETTE[name].background.light}">文字</span>`;
    expect(
      applyColorAction(
        doc,
        innerSelection(doc, "文字"),
        { kind: "set", target: "background", color: { kind: "native", name } },
        NATIVE_ON,
      ),
    ).toEqual({
      doc: expected,
      replace: { from: 0, to: doc.length, text: expected },
      selection: { from: 0, to: expected.length },
      notices: [],
    });
  });
});
