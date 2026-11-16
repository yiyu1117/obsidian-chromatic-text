import {
  Editor,
  Notice,
  Platform,
  Plugin,
  requireApiVersion,
  type Menu,
} from "obsidian";
import { BACKGROUND_PRESETS, backgroundPresetAction } from "./backgroundPalette";
import {
  applyColorAction,
  isSelectionColorable,
} from "./engine/applyColorAction";
import { inspectSelection } from "./engine/inspectSelection";
import type {
  ColorAction,
  ColorActionOptions,
  ColorTarget,
  EditorSelection,
  NoticeKind,
} from "./engine/types";
import { PRESET_COLORS } from "./palette";
import {
  PALETTE_LIMIT,
  mergePalette,
  parsePaletteFile,
  sanitizePalette,
  serializePalette,
} from "./paletteData";
import { ColorPanelModal } from "./ui/ColorPanelModal";
import { populateColorMenu, supportsSubmenu } from "./ui/editorMenu";
import { resolveEditorSelection } from "./ui/selectionResolver";

const NOTICE_MESSAGES: Record<NoticeKind, string> = {
  math: "所选范围内包含数学公式，公式在颜色区域内会失效。",
  wikilink: "所选范围内包含双链，双链在颜色区域内会失效。",
  "inline-code": "所选范围内包含行内代码，行内代码在颜色区域内会失效。",
};

const UNMAPPABLE_SELECTION_NOTICE = "无法识别所选范围，请先展开颜色标签后再试。";
const UNSUPPORTED_FILE_NOTICE = "当前环境不支持文件导入 / 导出。";
const PALETTE_FILE_NAME = "chromatic-text-palette.json";

// 移动端右键菜单以 sheet 形式收起，留出动画时间后再打开面板，避免面板被遮挡。
const MOBILE_MENU_CLOSE_DELAY_MS = 250;

interface ChromaticTextData {
  palette: string[];
}

function detectNativeHighlights(): boolean {
  try {
    return typeof requireApiVersion === "function" && requireApiVersion("1.14.0");
  } catch {
    return false;
  }
}

export default class ChromaticTextPlugin extends Plugin {
  // 启动时特性检测的结果；保留为公开字段，便于手工验收时在控制台置为 false 模拟旧版 Obsidian。
  submenuSupported = false;
  nativeHighlightsEnabled = false;

  private data: ChromaticTextData = { palette: [] };

  async onload(): Promise<void> {
    this.submenuSupported = supportsSubmenu();
    this.nativeHighlightsEnabled = detectNativeHighlights();
    await this.loadPaletteData();

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        this.addEditorMenuItems(menu, editor);
      }),
    );

    this.registerCommands();
  }

  private addEditorMenuItems(menu: Menu, editor: Editor): void {
    const resolved = resolveEditorSelection(editor);
    if (resolved.kind === "unmappable") {
      new Notice(UNMAPPABLE_SELECTION_NOTICE);
      return;
    }
    if (resolved.kind !== "selection") {
      return;
    }

    const { selection } = resolved;
    if (!isSelectionColorable(editor.getValue(), selection)) {
      return;
    }

    const inspection = inspectSelection(editor.getValue(), selection);
    populateColorMenu(menu, {
      useSubmenu: this.submenuSupported,
      inspection,
      palette: this.data.palette,
      handlers: {
        apply: (action) => {
          this.applyAction(editor, action, selection);
        },
        openPanel: (target) => {
          menu.hide();
          window.setTimeout(
            () => this.openColorPanel(editor, target, selection),
            Platform.isMobile ? MOBILE_MENU_CLOSE_DELAY_MS : 0,
          );
        },
      },
    });
  }

  private registerCommands(): void {
    for (const preset of PRESET_COLORS) {
      this.addCommand({
        id: `set-text-${preset.name}`,
        name: `文字颜色：${preset.label}`,
        editorCheckCallback: (checking, editor) =>
          this.commandCheck(checking, editor, {
            kind: "set",
            target: "text",
            color: preset.name,
          }),
      });
    }

    for (const preset of BACKGROUND_PRESETS) {
      this.addCommand({
        id: `set-background-${preset.name}`,
        name: `背景颜色：${preset.label}`,
        editorCheckCallback: (checking, editor) =>
          this.commandCheck(checking, editor, backgroundPresetAction(preset.name)),
      });
    }

    const clearCommands = [
      { id: "clear-text", name: "清除文字颜色", target: "text" as const },
      { id: "clear-background", name: "清除背景颜色", target: "background" as const },
    ];

    for (const { id, name, target } of clearCommands) {
      this.addCommand({
        id,
        name,
        editorCheckCallback: (checking, editor) =>
          this.commandCheck(checking, editor, { kind: "clear", target }),
      });
    }

    this.addCommand({
      id: "open-panel",
      name: "打开颜色面板",
      editorCheckCallback: (checking, editor) => {
        const resolved = resolveEditorSelection(editor);
        if (resolved.kind === "unmappable") {
          if (!checking) {
            new Notice(UNMAPPABLE_SELECTION_NOTICE);
          }
          return false;
        }
        if (resolved.kind !== "selection") {
          return false;
        }
        if (!isSelectionColorable(editor.getValue(), resolved.selection)) {
          return false;
        }
        if (!checking) {
          this.openColorPanel(editor, "text", resolved.selection);
        }
        return true;
      },
    });
  }

  // editorCheckCallback 会在判断可用性与真正执行时各调用一次；选区可能在两次调用之间变化，
  // 因此不跨调用缓存结果，执行时重新读取选区并重新计算。
  private commandCheck(
    checking: boolean,
    editor: Editor,
    action: ColorAction,
  ): boolean {
    const resolved = resolveEditorSelection(editor);
    if (resolved.kind === "unmappable") {
      if (!checking) {
        new Notice(UNMAPPABLE_SELECTION_NOTICE);
      }
      return false;
    }
    if (resolved.kind !== "selection") {
      return false;
    }

    const { selection } = resolved;
    if (
      applyColorAction(editor.getValue(), selection, action, this.actionOptions()) === null
    ) {
      return false;
    }
    if (!checking) {
      this.applyAction(editor, action, selection);
    }
    return true;
  }

  private actionOptions(): ColorActionOptions {
    return { nativeHighlights: this.nativeHighlightsEnabled };
  }

  private applyAction(
    editor: Editor,
    action: ColorAction,
    selection: EditorSelection,
  ): boolean {
    const result = applyColorAction(
      editor.getValue(),
      selection,
      action,
      this.actionOptions(),
    );
    if (result === null) {
      return false;
    }
    if (result.changed === false) {
      return true;
    }

    // 先提示、后修改文本：用户在颜色写入文档前就能看到失效语法提醒。
    for (const kind of new Set(result.notices)) {
      new Notice(NOTICE_MESSAGES[kind]);
    }

    editor.replaceRange(
      result.replace.text,
      editor.offsetToPos(result.replace.from),
      editor.offsetToPos(result.replace.to),
    );
    editor.setSelection(
      editor.offsetToPos(result.selection.from),
      editor.offsetToPos(result.selection.to),
    );

    return true;
  }

  private openColorPanel(
    editor: Editor,
    target: ColorTarget,
    selection: EditorSelection,
  ): void {
    const inspection = inspectSelection(editor.getValue(), selection);
    new ColorPanelModal(this.app, {
      initialTarget: target,
      inspection,
      nativeHighlights: this.nativeHighlightsEnabled,
      getPalette: () => this.data.palette,
      onPaletteChange: (next) => this.savePalette(next),
      onImportPalette: (onImported) => this.importPaletteFromFile(onImported),
      onExportPalette: () => this.exportPalette(),
      onApply: (action) => this.applyAction(editor, action, selection),
    }).open();
  }

  private async loadPaletteData(): Promise<void> {
    try {
      const loaded = (await this.loadData()) as Partial<ChromaticTextData> | null;
      this.data = { palette: sanitizePalette(loaded?.palette) };
    } catch {
      this.data = { palette: [] };
    }
  }

  private savePalette(next: string[]): void {
    this.data = { palette: sanitizePalette(next) };
    void this.saveData(this.data).catch(() => {
      new Notice("色板保存失败，请检查插件数据目录。");
    });
  }

  private importPaletteFromFile(onImported: () => void): void {
    if (Platform.isMobile) {
      new Notice(UNSUPPORTED_FILE_NOTICE);
      return;
    }

    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file === undefined) {
        return;
      }
      void file
        .text()
        .then((text) => {
          try {
            const result = mergePalette(this.data.palette, parsePaletteFile(text));
            this.savePalette(result.palette);
            const parts = [
              `导入 ${result.imported} 个颜色，跳过 ${result.skipped} 个。`,
            ];
            if (result.truncated > 0) {
              parts.push(
                `色板最多 ${PALETTE_LIMIT} 个颜色，已截断 ${result.truncated} 个。`,
              );
            }
            new Notice(parts.join(" "));
            onImported();
          } catch (error) {
            const message =
              error instanceof Error ? error.message : "文件无法读取。";
            new Notice(`导入失败：${message}`);
          }
        })
        .catch(() => {
          new Notice("导入失败：文件无法读取。");
        });
    };
    input.click();
  }

  private exportPalette(): void {
    if (Platform.isMobile) {
      new Notice(UNSUPPORTED_FILE_NOTICE);
      return;
    }

    try {
      const blob = new Blob([serializePalette(this.data.palette)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = PALETTE_FILE_NAME;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      new Notice(UNSUPPORTED_FILE_NOTICE);
    }
  }
}
