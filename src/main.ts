import { Editor, Plugin } from "obsidian";
import { applyColorAction } from "./engine/applyColorAction";
import { PRESET_PALETTE } from "./palette";

const RED = PRESET_PALETTE.red;

export default class ChromaticTextPlugin extends Plugin {
  onload(): void {
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        if (!editor.somethingSelected()) {
          return;
        }

        menu.addItem((item) =>
          item
            .setTitle(`文字颜色：${RED.label}`)
            .setIcon("palette")
            .onClick(() => this.applyTextColor(editor)),
        );
      }),
    );
  }

  private applyTextColor(editor: Editor): void {
    const selection = {
      from: editor.posToOffset(editor.getCursor("from")),
      to: editor.posToOffset(editor.getCursor("to")),
    };

    const result = applyColorAction(editor.getValue(), selection, {
      kind: "set",
      target: "text",
      color: "red",
    });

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
