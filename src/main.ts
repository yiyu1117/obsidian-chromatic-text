import { Editor, Notice, Plugin } from "obsidian";
import { applyColorAction, isSelectionColorable } from "./engine/applyColorAction";
import type { ColorAction, NoticeKind } from "./engine/types";
import { PRESET_COLORS } from "./palette";

const NOTICE_LABELS: Record<NoticeKind, string> = {
  math: "数学公式",
  wikilink: "双链",
  "inline-code": "行内代码",
};

export default class ChromaticTextPlugin extends Plugin {
  onload(): void {
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        if (!editor.somethingSelected()) {
          return;
        }

        const selection = {
          from: editor.posToOffset(editor.getCursor("from")),
          to: editor.posToOffset(editor.getCursor("to")),
        };
        if (!isSelectionColorable(editor.getValue(), selection)) {
          return;
        }

        for (const preset of PRESET_COLORS) {
          menu.addItem((item) =>
            item
              .setTitle(`文字颜色：${preset.label}`)
              .setIcon("palette")
              .onClick(() =>
                this.applyAction(editor, {
                  kind: "set",
                  target: "text",
                  color: preset.name,
                }),
              ),
          );
        }

        menu.addSeparator();

        for (const preset of PRESET_COLORS) {
          menu.addItem((item) =>
            item
              .setTitle(`背景颜色：${preset.label}`)
              .setIcon("highlighter")
              .onClick(() =>
                this.applyAction(editor, {
                  kind: "set",
                  target: "background",
                  color: preset.name,
                }),
              ),
          );
        }

        menu.addSeparator();

        menu.addItem((item) =>
          item
            .setTitle("清除文字颜色")
            .setIcon("eraser")
            .onClick(() => this.applyAction(editor, { kind: "clear", target: "text" })),
        );

        menu.addItem((item) =>
          item
            .setTitle("清除背景颜色")
            .setIcon("eraser")
            .onClick(() => this.applyAction(editor, { kind: "clear", target: "background" })),
        );
      }),
    );
  }

  private applyAction(editor: Editor, action: ColorAction): void {
    const selection = {
      from: editor.posToOffset(editor.getCursor("from")),
      to: editor.posToOffset(editor.getCursor("to")),
    };

    const result = applyColorAction(editor.getValue(), selection, action);
    if (!result) {
      return;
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

    this.showNotices(result.notices);
  }

  private showNotices(notices: NoticeKind[]): void {
    if (notices.length === 0) {
      return;
    }

    const labels = notices.map((notice) => NOTICE_LABELS[notice]).join("、");
    new Notice(`已上色。注意：颜色区域内的${labels}会失效并显示为普通文本。`);
  }
}
