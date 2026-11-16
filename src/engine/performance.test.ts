import { describe, expect, it } from "vitest";
import { applyColorAction } from "./applyColorAction";
import type { ColorAction, EditorSelection } from "./types";

const TARGET_LENGTH = 30_000;

/**
 * 构造接近真实笔记的大文档：中文、英文、数字、emoji 与段落空行混排。
 * 截断时避免把 emoji 的 UTF-16 代理对切成半个字符。
 */
function buildLargeDocument(targetLength = TARGET_LENGTH): string {
  const block =
    "这是用于性能测试的中文段落，包含 English words、数字 12345 与 emoji 🙂。\n\n" +
    "第二行用于模拟跨行文字，覆盖常见的笔记输入场景。\n\n";
  let doc = "";
  while (doc.length < targetLength) {
    doc += block;
  }
  doc = doc.slice(0, targetLength);
  if (/[\uD800-\uDBFF]$/.test(doc)) {
    doc = doc.slice(0, -1);
  }
  return doc;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.POSITIVE_INFINITY;
}

/**
 * 200ms 是「单次交互是否可感知卡顿」的宽松上限：低于该值时用户几乎无感。
 * 测量前先预热一次以排除 JIT/模块初始化，取 5 次运行的中位数以规避偶发 GC 抖动；
 * 只断言中位数、不断言最大值，避免 CI 环境抖动造成 flaky。
 */
const PERCEIVED_LAG_BUDGET_MS = 200;

function measureAction(
  doc: string,
  selection: EditorSelection,
  action: ColorAction,
): number {
  applyColorAction(doc, selection, action);

  const durations: number[] = [];
  for (let index = 0; index < 5; index += 1) {
    const start = performance.now();
    const result = applyColorAction(doc, selection, action);
    durations.push(performance.now() - start);
    expect(result).not.toBeNull();
  }
  return median(durations);
}

describe("applyColorAction 性能", () => {
  it(
    "约 3 万字符文档的典型选区应在无感预算内完成",
    () => {
      const doc = buildLargeDocument();
      const from = Math.floor(doc.length / 3);
      const selection = { from, to: Math.min(from + 3_000, doc.length) };

      const duration = measureAction(doc, selection, {
        kind: "set",
        target: "text",
        color: "red",
      });

      expect(doc.length).toBeGreaterThanOrEqual(29_000);
      expect(duration).toBeLessThan(PERCEIVED_LAG_BUDGET_MS);
    },
    10_000,
  );

  it(
    "约 3 万字符文档的整篇选区应在无感预算内完成",
    () => {
      const doc = buildLargeDocument();
      const selection = { from: 0, to: doc.length };

      const duration = measureAction(doc, selection, {
        kind: "set",
        target: "background",
        color: "yellow",
      });

      expect(duration).toBeLessThan(PERCEIVED_LAG_BUDGET_MS);
    },
    10_000,
  );

  it(
    "大量未闭合双链不应退化为平方复杂度",
    () => {
      // 旧实现会对每个 "[[" 向后扫描到选区末尾，3 万字符时约 900ms。
      const doc = "[[".repeat(15_000);
      const duration = measureAction(doc, { from: 0, to: doc.length }, {
        kind: "set",
        target: "text",
        color: "red",
      });

      expect(duration).toBeLessThan(PERCEIVED_LAG_BUDGET_MS);
    },
    10_000,
  );

  it(
    "大量未闭合 == 不应退化为平方复杂度",
    () => {
      // 每个 "==" 都会向后寻找闭合标记；没有预计算时 24k 字符约需 1 秒以上。
      const doc = "==a ".repeat(6_000);
      const duration = measureAction(doc, { from: 0, to: doc.length }, {
        kind: "set",
        target: "text",
        color: "red",
      });

      expect(duration).toBeLessThan(PERCEIVED_LAG_BUDGET_MS);
    },
    10_000,
  );
});
