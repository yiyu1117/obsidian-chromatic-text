import { MenuItem, type Menu } from "obsidian";
import {
  BACKGROUND_PRESETS,
  backgroundPresetAction,
  isCurrentBackgroundPreset,
} from "../backgroundPalette";
import type { InspectedColor, SelectionInspection } from "../engine/inspectSelection";
import type { ColorAction, ColorTarget } from "../engine/types";
import { PRESET_COLORS } from "../palette";
import { isCurrentPreset } from "./inspection";

interface SubmenuMenu {
  addItem(callback: (item: MenuItem) => unknown): unknown;
  addSeparator(): unknown;
}

type SubmenuMenuItem = MenuItem & {
  setSubmenu(): SubmenuMenu;
};

export interface ColorMenuHandlers {
  apply(action: ColorAction): void;
  openPanel(target: ColorTarget): void;
}

export function supportsSubmenu(): boolean {
  try {
    const prototype = MenuItem.prototype as unknown as { setSubmenu?: unknown };
    return typeof prototype.setSubmenu === "function";
  } catch {
    return false;
  }
}

function addColorSubmenu(
  menu: Menu,
  target: ColorTarget,
  title: string,
  icon: "palette" | "highlighter",
  current: InspectedColor,
  handlers: ColorMenuHandlers,
): void {
  menu.addItem((item) => {
    item.setTitle(title).setIcon(icon);
    const submenu = (item as SubmenuMenuItem).setSubmenu();

    if (target === "background") {
      for (const preset of BACKGROUND_PRESETS) {
        submenu.addItem((entry) =>
          entry
            .setTitle(preset.label)
            .setChecked(isCurrentBackgroundPreset(current, preset.name))
            .onClick(() => handlers.apply(backgroundPresetAction(preset.name))),
        );
      }
    } else {
      for (const preset of PRESET_COLORS) {
        submenu.addItem((entry) =>
          entry
            .setTitle(preset.label)
            .setChecked(isCurrentPreset(current, preset.name))
            .onClick(() =>
              handlers.apply({
                kind: "set",
                target,
                color: preset.name,
              }),
            ),
        );
      }
    }

    submenu.addSeparator();

    submenu.addItem((entry) =>
      entry
        .setTitle("更多…")
        .setIcon("more-horizontal")
        .setChecked(current.kind === "custom")
        .onClick(() => handlers.openPanel(target)),
    );

    submenu.addItem((entry) =>
      entry
        .setTitle("无")
        .setIcon("eraser")
        .setChecked(current.kind === "none")
        .onClick(() =>
          handlers.apply({
            kind: "clear",
            target,
          }),
        ),
    );
  });
}

export function populateColorMenu(
  menu: Menu,
  options: {
    useSubmenu: boolean;
    inspection: SelectionInspection;
    handlers: ColorMenuHandlers;
  },
): void {
  if (!options.useSubmenu) {
    menu.addItem((item) =>
      item
        .setTitle("颜色…")
        .setIcon("palette")
        .onClick(() => options.handlers.openPanel("text")),
    );
    return;
  }

  addColorSubmenu(
    menu,
    "text",
    "文字颜色",
    "palette",
    options.inspection.text,
    options.handlers,
  );
  addColorSubmenu(
    menu,
    "background",
    "背景颜色",
    "highlighter",
    options.inspection.background,
    options.handlers,
  );
}
