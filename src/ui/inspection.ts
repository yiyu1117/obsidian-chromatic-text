import type { InspectedColor, SelectionInspection } from "../engine/inspectSelection";
import type { ColorTarget } from "../engine/types";
import type { PresetColor } from "../palette";

const TARGET_PROPERTY: Record<ColorTarget, "text" | "background"> = {
  text: "text",
  background: "background",
};

export function inspectionForTarget(
  inspection: SelectionInspection,
  target: ColorTarget,
): InspectedColor {
  return inspection[TARGET_PROPERTY[target]];
}

export function isCurrentPreset(current: InspectedColor, name: PresetColor): boolean {
  return current.kind === "preset" && current.name === name;
}
