import { Editor, Plugin } from "obsidian";
import { applyColorAction } from "./engine/applyColorAction";
import type { ColorAction } from "./engine/types";
import { PRESET_COLORS } from "./palette";

export default class ChromaticTextPlugin extends Plugin {
  onload(): void {
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        if (!editor.somethingSelected()) {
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
  }
}
