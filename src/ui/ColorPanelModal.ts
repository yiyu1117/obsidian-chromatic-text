import { App, Modal } from "obsidian";
import type { SelectionInspection } from "../engine/inspectSelection";
import type { ColorAction, ColorTarget } from "../engine/types";
import { normalizeHex } from "../hex";
import { PRESET_COLORS, PRESET_PALETTE, type PresetColor } from "../palette";

export interface ColorPanelOptions {
  initialTarget: ColorTarget;
  inspection: SelectionInspection;
  onApply: (action: ColorAction) => boolean;
}

interface PresetButton {
  preset: PresetColor;
  button: HTMLButtonElement;
  dot: HTMLElement;
}

const TARGET_LABELS: Record<ColorTarget, string> = {
  text: "文字颜色",
  background: "背景颜色",
};

const TARGET_ICONS: Record<ColorTarget, string> = {
  text: "文",
  background: "底",
};

export class ColorPanelModal extends Modal {
  private readonly inspection: SelectionInspection;
  private readonly onApply: (action: ColorAction) => boolean;
  private target: ColorTarget;
  private draftHex: string;

  private targetButtons!: Record<ColorTarget, HTMLButtonElement>;
  private presetButtons: PresetButton[] = [];
  private colorInput!: HTMLInputElement;
  private hexInput!: HTMLInputElement;
  private previewEl!: HTMLElement;
  private errorEl!: HTMLElement;
  private clearButton!: HTMLButtonElement;

  constructor(app: App, options: ColorPanelOptions) {
    super(app);
    this.inspection = options.inspection;
    this.onApply = options.onApply;
    this.target = options.initialTarget;
    this.draftHex = this.initialHexFor(options.initialTarget);
  }

  onOpen(): void {
    this.setTitle("颜色");
    this.contentEl.addClass("ct-color-panel");

    this.buildTargetSwitch();
    this.buildPresetGrid();
    this.buildCustomEditor();
    this.buildActions();
    this.refreshTargetState();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private initialHexFor(target: ColorTarget): string {
    const current = target === "text" ? this.inspection.text : this.inspection.background;
    if (current.kind === "custom") {
      return current.hex;
    }
    if (current.kind === "preset") {
      return PRESET_PALETTE[current.name][target].light;
    }
    return "#123456";
  }

  private buildTargetSwitch(): void {
    const section = this.contentEl.createDiv({ cls: "ct-panel-section" });
    section.createDiv({ cls: "ct-panel-label", text: "作用目标" });
    const row = section.createDiv({ cls: "ct-panel-targets" });

    for (const target of ["text", "background"] as const) {
      const button = row.createEl("button", {
        cls: "ct-panel-target",
        attr: { type: "button" },
      });
      button.createSpan({ cls: "ct-target-icon", text: TARGET_ICONS[target] });
      button.createSpan({ text: TARGET_LABELS[target] });
      button.addEventListener("click", () => {
        this.target = target;
        this.refreshTargetState();
      });
      this.targetButtons[target] = button;
    }
  }

  private buildPresetGrid(): void {
    const section = this.contentEl.createDiv({ cls: "ct-panel-section" });
    section.createDiv({ cls: "ct-panel-label", text: "预设颜色" });
    const grid = section.createDiv({ cls: "ct-preset-grid" });

    this.presetButtons = [];
    for (const preset of PRESET_COLORS) {
      const button = grid.createEl("button", {
        cls: "ct-preset-button",
        attr: { type: "button", "aria-label": preset.label },
      });
      const dot = button.createSpan({ cls: "ct-swatch-dot" });
      button.createSpan({ cls: "ct-preset-label", text: preset.label });
      button.addEventListener("click", () => {
        this.runAction(
          { kind: "set", target: this.target, color: preset.name },
          "当前选区无法应用此颜色。",
        );
      });
      this.presetButtons.push({ preset: preset.name, button, dot });
    }
  }

  private buildCustomEditor(): void {
    const section = this.contentEl.createDiv({ cls: "ct-panel-section" });
    section.createDiv({ cls: "ct-panel-label", text: "自定义颜色" });

    const row = section.createDiv({ cls: "ct-custom-row" });
    this.colorInput = row.createEl("input", {
      cls: "ct-color-input",
      attr: { type: "color", "aria-label": "系统取色器" },
    });
    this.hexInput = row.createEl("input", {
      cls: "ct-hex-input",
      attr: {
        type: "text",
        placeholder: "#123456",
        spellcheck: "false",
        "aria-label": "HEX 颜色值",
      },
    });

    this.colorInput.value = this.draftHex;
    this.hexInput.value = this.draftHex;

    this.colorInput.addEventListener("input", () => {
      this.draftHex = this.colorInput.value;
      this.hexInput.value = this.draftHex;
      this.updatePreview();
      this.clearError();
    });

    this.hexInput.addEventListener("input", () => {
      const normalized = normalizeHex(this.hexInput.value);
      if (normalized !== null) {
        this.draftHex = normalized;
        this.colorInput.value = normalized;
        this.updatePreview();
        this.clearError();
      }
    });

    this.hexInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        this.applyCustom();
      }
    });

    this.previewEl = section.createDiv({
      cls: "ct-panel-preview",
      text: "示例文字",
    });

    this.errorEl = section.createDiv({ cls: "ct-panel-error" });
    this.errorEl.hidden = true;

    this.updatePreview();
  }

  private buildActions(): void {
    const row = this.contentEl.createDiv({ cls: "ct-panel-actions" });

    const applyButton = row.createEl("button", {
      cls: "mod-cta",
      text: "应用自定义颜色",
      attr: { type: "button" },
    });
    applyButton.addEventListener("click", () => this.applyCustom());

    this.clearButton = row.createEl("button", {
      cls: "mod-warning",
      text: "清除当前颜色",
      attr: { type: "button" },
    });
    this.clearButton.addEventListener("click", () => {
      this.runAction(
        { kind: "clear", target: this.target },
        "当前选区没有可清除的该颜色。",
      );
    });

    const cancelButton = row.createEl("button", {
      text: "取消",
      attr: { type: "button" },
    });
    cancelButton.addEventListener("click", () => this.close());
  }

  private refreshTargetState(): void {
    for (const target of ["text", "background"] as const) {
      this.targetButtons[target].classList.toggle("is-active", target === this.target);
      this.targetButtons[target].setAttribute(
        "aria-pressed",
        target === this.target ? "true" : "false",
      );
    }

    const current = this.target === "text" ? this.inspection.text : this.inspection.background;
    for (const { preset, button, dot } of this.presetButtons) {
      button.classList.toggle(
        "is-active",
        current.kind === "preset" && current.name === preset,
      );
      dot.style.backgroundColor = PRESET_PALETTE[preset][this.target].light;
    }

    this.clearButton.textContent =
      this.target === "text" ? "清除文字颜色" : "清除背景颜色";
    this.updatePreview();
  }

  private updatePreview(): void {
    this.previewEl.style.color = this.target === "text" ? this.draftHex : "";
    this.previewEl.style.backgroundColor =
      this.target === "background" ? this.draftHex : "";
  }

  private applyCustom(): void {
    const hex = normalizeHex(this.hexInput.value);
    if (hex === null) {
      this.showError("请输入有效的 HEX 颜色，例如 #123456。");
      return;
    }
    this.draftHex = hex;
    this.colorInput.value = hex;
    this.hexInput.value = hex;
    this.runAction(
      { kind: "set", target: this.target, color: { hex } },
      "当前选区无法应用此颜色。",
    );
  }

  private runAction(action: ColorAction, failureMessage: string): void {
    if (this.onApply(action)) {
      this.close();
      return;
    }
    this.showError(failureMessage);
  }

  private showError(message: string): void {
    this.errorEl.textContent = message;
    this.errorEl.hidden = false;
  }

  private clearError(): void {
    this.errorEl.textContent = "";
    this.errorEl.hidden = true;
  }
}
