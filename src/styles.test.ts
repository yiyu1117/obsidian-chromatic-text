import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PRESET_COLORS, PRESET_PALETTE } from "./palette";

interface DarkRule {
  property: string;
  value: string;
}

const DARK_RULE_PATTERN =
  /body\.theme-dark \.ct-(fg|bg)-([a-z]+) \{\s*(color|background-color):\s*(#[0-9a-fA-F]{6})\s*!important;\s*\}/g;

function readDarkRules(): Map<string, DarkRule> {
  const css = readFileSync(resolve(process.cwd(), "styles.css"), "utf8");
  const rules = new Map<string, DarkRule>();
  let match: RegExpExecArray | null;

  while ((match = DARK_RULE_PATTERN.exec(css)) !== null) {
    const kind = match[1] ?? "";
    const name = match[2] ?? "";
    rules.set(`${kind}:${name}`, {
      property: match[3] ?? "",
      value: (match[4] ?? "").toLowerCase(),
    });
  }

  return rules;
}

describe("styles.css 深色主题覆盖规则", () => {
  const rules = readDarkRules();

  it("恰好定义九条文字色与九条背景色规则", () => {
    expect(rules.size).toBe(18);
  });

  it.each(PRESET_COLORS)(
    "预设色 $name 的深色值、class 名与 !important 与色板一致",
    (preset) => {
      expect(rules.get(`fg:${preset.name}`)).toEqual({
        property: "color",
        value: preset.text.dark.toLowerCase(),
      });
      expect(rules.get(`bg:${preset.name}`)).toEqual({
        property: "background-color",
        value: preset.background.dark.toLowerCase(),
      });
    },
  );

  it("每条规则的值都来自色板，不存在漂移的额外颜色", () => {
    expect(PRESET_COLORS).toHaveLength(9);
    for (const preset of PRESET_COLORS) {
      expect(rules.get(`fg:${preset.name}`)?.value).toBe(
        PRESET_PALETTE[preset.name].text.dark,
      );
      expect(rules.get(`bg:${preset.name}`)?.value).toBe(
        PRESET_PALETTE[preset.name].background.dark,
      );
    }
  });
});
