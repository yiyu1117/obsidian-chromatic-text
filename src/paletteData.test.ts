import { describe, expect, it } from "vitest";
import {
  PALETTE_LIMIT,
  addPaletteColor,
  mergePalette,
  movePaletteColor,
  parsePaletteFile,
  removePaletteColor,
  sanitizePalette,
  serializePalette,
} from "./paletteData";

describe("sanitizePalette", () => {
  it.each([
    { name: "非数组返回空色带", input: null },
    { name: "对象返回空色带", input: { colors: ["#ff0000"] } },
    { name: "字符串返回空色带", input: "#ff0000" },
  ])("$name", ({ input }) => {
    expect(sanitizePalette(input)).toEqual([]);
  });

  it("规范化、去重并保持顺序", () => {
    expect(
      sanitizePalette(["#AbC", "ff0000", "#FF0000", 123, "#12345", "#aabbcc"]),
    ).toEqual(["#aabbcc", "#ff0000"]);
  });

  it("截断到色带上限", () => {
    const input = Array.from(
      { length: PALETTE_LIMIT + 5 },
      (_, index) => `#${index.toString(16).padStart(6, "0")}`,
    );
    expect(sanitizePalette(input)).toHaveLength(PALETTE_LIMIT);
  });
});

describe("addPaletteColor", () => {
  it("规范化后追加到末尾", () => {
    expect(addPaletteColor(["#ff0000"], "#AbC")).toEqual({
      ok: true,
      palette: ["#ff0000", "#aabbcc"],
    });
  });

  it("无效 HEX 返回 invalid", () => {
    expect(addPaletteColor([], "red")).toEqual({ ok: false, reason: "invalid" });
  });

  it("重复颜色返回 duplicate", () => {
    expect(addPaletteColor(["#aabbcc"], "#ABC")).toEqual({
      ok: false,
      reason: "duplicate",
    });
  });

  it("达到上限返回 limit", () => {
    const palette = Array.from(
      { length: PALETTE_LIMIT },
      (_, index) => `#${index.toString(16).padStart(6, "0")}`,
    );
    expect(addPaletteColor(palette, "#ffffff")).toEqual({
      ok: false,
      reason: "limit",
    });
  });
});

describe("removePaletteColor", () => {
  it("删除规范化匹配的颜色并保持顺序", () => {
    expect(removePaletteColor(["#ff0000", "#00ff00", "#0000ff"], "#FF0000")).toEqual([
      "#00ff00",
      "#0000ff",
    ]);
  });

  it("颜色不存在时保持原样", () => {
    expect(removePaletteColor(["#ff0000"], "#123456")).toEqual(["#ff0000"]);
  });

  it("无效输入不改变色带", () => {
    expect(removePaletteColor(["#ff0000"], "red")).toEqual(["#ff0000"]);
  });
});

describe("movePaletteColor", () => {
  const palette = ["#111111", "#222222", "#333333", "#444444"];

  it("向前移动", () => {
    expect(movePaletteColor(palette, 3, 1)).toEqual([
      "#111111",
      "#444444",
      "#222222",
      "#333333",
    ]);
  });

  it("向后移动", () => {
    expect(movePaletteColor(palette, 0, 2)).toEqual([
      "#222222",
      "#333333",
      "#111111",
      "#444444",
    ]);
  });

  it("相同索引或越界时保持原顺序", () => {
    expect(movePaletteColor(palette, 2, 2)).toEqual(palette);
    expect(movePaletteColor(palette, -1, 2)).toEqual(palette);
    expect(movePaletteColor(palette, 0, 99)).toEqual(palette);
  });

  it("不修改传入数组", () => {
    const original = [...palette];
    movePaletteColor(palette, 0, 3);
    expect(palette).toEqual(original);
  });
});

describe("parsePaletteFile", () => {
  it("接受纯数组", () => {
    expect(parsePaletteFile('["#ff0000","#00ff00"]')).toEqual(["#ff0000", "#00ff00"]);
  });

  it("接受带 colors 的对象", () => {
    expect(parsePaletteFile('{"version":1,"colors":["#ff0000"]}')).toEqual([
      "#ff0000",
    ]);
  });

  it("忽略文件开头的 BOM", () => {
    expect(parsePaletteFile('﻿["#ff0000"]')).toEqual(["#ff0000"]);
  });

  it("保留非字符串项，交给合并阶段跳过", () => {
    expect(parsePaletteFile('["#ff0000", 42, null]')).toEqual(["#ff0000", 42, null]);
  });

  it("无效 JSON 抛出中文错误", () => {
    expect(() => parsePaletteFile("{")).toThrow("文件不是有效的 JSON。");
  });

  it("结构不正确时抛出中文错误", () => {
    expect(() => parsePaletteFile('{"version":1}')).toThrow(
      "文件格式不正确：需要颜色数组或包含 colors 数组的对象。",
    );
    expect(() => parsePaletteFile('"#ff0000"')).toThrow("文件格式不正确");
  });
});

describe("mergePalette", () => {
  it("保留现有顺序并把新颜色追加到末尾", () => {
    expect(mergePalette(["#ff0000", "#00ff00"], ["#0000ff", "#ffff00"])).toEqual({
      palette: ["#ff0000", "#00ff00", "#0000ff", "#ffff00"],
      imported: 2,
      skipped: 0,
      truncated: 0,
    });
  });

  it("按规范化 HEX 去重并跳过无效项", () => {
    expect(
      mergePalette(["#ff0000"], ["#FF0000", "#AbC", 42, "red", "#aabbcc"]),
    ).toEqual({
      palette: ["#ff0000", "#aabbcc"],
      imported: 1,
      skipped: 4,
      truncated: 0,
    });
  });

  it("导入内部的重复项也只保留一次", () => {
    expect(mergePalette([], ["#abcdef", "#ABCDEF"])).toEqual({
      palette: ["#abcdef"],
      imported: 1,
      skipped: 1,
      truncated: 0,
    });
  });

  it("超过上限时截断并统计", () => {
    const existing = Array.from(
      { length: PALETTE_LIMIT - 1 },
      (_, index) => `#${index.toString(16).padStart(6, "0")}`,
    );
    const result = mergePalette(existing, ["#fefefe", "#fdfdfd"]);
    expect(result.palette).toHaveLength(PALETTE_LIMIT);
    expect(result.imported).toBe(1);
    expect(result.truncated).toBe(1);
    expect(result.skipped).toBe(0);
  });

  it("对现有色带也做规范化和去重", () => {
    expect(mergePalette(["#ABC", "#abc", "#ff0000"], [])).toEqual({
      palette: ["#aabbcc", "#ff0000"],
      imported: 0,
      skipped: 0,
      truncated: 0,
    });
  });
});

describe("serializePalette", () => {
  it("导出为带版本号的格式化 JSON", () => {
    expect(serializePalette(["#ff0000", "#aabbcc"])).toBe(
      '{\n  "version": 1,\n  "colors": [\n    "#ff0000",\n    "#aabbcc"\n  ]\n}',
    );
  });
});
