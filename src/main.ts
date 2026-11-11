import { Editor, Notice, Plugin, type Menu } from "obsidian";
import {
  applyColorAction,
  isSelectionColorable,
} from "./engine/applyColorAction";
import { inspectSelection } from "./engine/inspectSelection";
import type {
  ColorAction,
  ColorTarget,
  EditorSelection,
  NoticeKind,
} from "./engine/types";
import { PRESET_COLORS } from "./palette";
import { ColorPanelModal } from "./ui/ColorPanelModal";
import { populateColorMenu, supportsSubmenu } from "./ui/editorMenu";

const NOTICE_MESSAGES: Record<NoticeKind, string> = {
  math: "所选范围内包含数学公式，公式在颜色区域内会失效。",
  wikilink: "所选范围内包含双链，双链在颜色区域内会失效。",
  "inline-code": "所选范围内包含行内代码，行内代码在颜色区域内会失效。",
};

export default class ChromaticTextPlugin extends Plugin {
  // 启动时特性检测的结果；手工验收时可在控制台置为 false 模拟旧版 Obsidian。
  submenuSupported = false;

  onload(): void {
    this.submenuSupported = supportsSubmenu();

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        this.addEditorMenuItems(menu, editor);
      }),
    );

    this.registerCommands();
  }

  private addEditorMenuItems(menu: Menu, editor: Editor): void {
    const selection = this.readSelection(editor);
    if (selection === null) {
      return;
    }
    if (!isSelectionColorable(editor.getValue(), selection)) {
      return;
    }

    const inspection = inspectSelection(editor.getValue(), selection);
    populateColorMenu(menu, {
      useSubmenu: this.submenuSupported,
      inspection,
      handlers: {
        apply: (action) => {
          this.applyAction(editor, action, selection);
        },
        openPanel: (target) => {
          this.openColorPanel(editor, target, selection);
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

      this.addCommand({
        id: `set-background-${preset.name}`,
        name: `背景颜色：${preset.label}`,
        editorCheckCallback: (checking, editor) =>
          this.commandCheck(checking, editor, {
            kind: "set",
            target: "background",
            color: preset.name,
          }),
      });
    }

    this.addCommand({
      id: "clear-text",
      name: "清除文字颜色",
      editorCheckCallback: (checking, editor) =>
        this.commandCheck(checking, editor, { kind: "clear", target: "text" }),
    });

    this.addCommand({
      id: "clear-background",
      name: "清除背景颜色",
      editorCheckCallback: (checking, editor) =>
        this.commandCheck(checking, editor, {
          kind: "clear",
          target: "background",
        }),
    });

    this.addCommand({
      id: "open-panel",
      name: "打开颜色面板",
      editorCheckCallback: (checking, editor) => {
        const selection = this.readSelection(editor);
        if (selection === null) {
          return false;
        }
        if (!isSelectionColorable(editor.getValue(), selection)) {
          return false;
        }
        if (!checking) {
          this.openColorPanel(editor, "text", selection);
        }
        return true;
      },
    });
  }

  private commandCheck(
    checking: boolean,
    editor: Editor,
    action: ColorAction,
  ): boolean {
    const selection = this.readSelection(editor);
    if (selection === null) {
      return false;
    }
    if (applyColorAction(editor.getValue(), selection, action) === null) {
      return false;
    }
    if (!checking) {
      this.applyAction(editor, action, selection);
    }
    return true;
  }

  private readSelection(editor: Editor): EditorSelection | null {
    const from = editor.posToOffset(editor.getCursor("from"));
    const to = editor.posToOffset(editor.getCursor("to"));
    return from < to ? { from, to } : null;
  }

  private applyAction(
    editor: Editor,
    action: ColorAction,
    selection: EditorSelection | null = this.readSelection(editor),
  ): boolean {
    if (selection === null) {
      return false;
    }

    const result = applyColorAction(editor.getValue(), selection, action);
    if (result === null) {
      return false;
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

    for (const kind of new Set(result.notices)) {
      new Notice(NOTICE_MESSAGES[kind]);
    }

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
      onApply: (action) => this.applyAction(editor, action, selection),
    }).open();
  }
}
