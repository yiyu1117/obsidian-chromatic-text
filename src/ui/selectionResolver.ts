import type { Editor } from "obsidian";
import { buildRenderedSourceMap } from "../engine/renderMapping";
import { scanColorSpans, type ManagedSpan } from "../engine/spanScanner";
import type { EditorSelection } from "../engine/types";

export type SelectionResolution =
  | { kind: "selection"; selection: EditorSelection }
  | { kind: "none" }
  | { kind: "unmappable" };

interface EditorViewLike {
  posAtDOM?: (node: Node, offset?: number) => number;
  contentDOM?: HTMLElement | null;
}

type EndpointResult =
  | { kind: "mapped"; offset: number }
  | { kind: "failed" }
  | { kind: "unmappable" };

function readCmOffsets(editor: Editor): EditorSelection {
  return {
    from: editor.posToOffset(editor.getCursor("from")),
    to: editor.posToOffset(editor.getCursor("to")),
  };
}

function getEditorView(editor: Editor): EditorViewLike | null {
  const cm = (editor as unknown as { cm?: unknown }).cm;
  if (cm === null || typeof cm !== "object") {
    return null;
  }
  const view = cm as EditorViewLike;
  return typeof view.posAtDOM === "function" ? view : null;
}

function posAtDom(view: EditorViewLike, node: Node, offset: number): number | null {
  try {
    const position = view.posAtDOM?.(node, offset);
    return typeof position === "number" && Number.isInteger(position) ? position : null;
  } catch {
    return null;
  }
}

function closestHtmlWidget(node: Node | null): HTMLElement | null {
  if (node === null) {
    return null;
  }
  const element =
    node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return element?.closest<HTMLElement>(".cm-html-embed") ?? null;
}

function findColorSpanAtWidget(doc: string, widgetPosition: number): ManagedSpan | null {
  const spans = scanColorSpans(doc);
  const exact = spans.find((span) => span.openStart === widgetPosition);
  if (exact !== undefined) {
    return exact;
  }
  return (
    spans.find(
      (span) => span.openStart <= widgetPosition && widgetPosition < span.innerStart,
    ) ?? null
  );
}

function createNamedEntityDecoder(
  document: Document,
): (name: string) => string | null {
  const decoder = document.createElement("textarea");
  return (name) => {
    decoder.innerHTML = `&${name};`;
    const decoded = decoder.value;
    return decoded === `&${name};` ? null : decoded;
  };
}

function renderedOffsetInWidget(
  widget: HTMLElement,
  node: Node,
  offset: number,
): number | null {
  if (node !== widget && !widget.contains(node)) {
    return null;
  }
  try {
    const range = widget.ownerDocument.createRange();
    range.selectNodeContents(widget);
    range.setEnd(node, offset);
    return range.toString().length;
  } catch {
    return null;
  }
}

function mapEndpoint(
  view: EditorViewLike,
  doc: string,
  node: Node,
  offset: number,
): EndpointResult {
  const widget = closestHtmlWidget(node);

  if (widget !== null) {
    const widgetPosition = posAtDom(view, widget, 0);
    if (widgetPosition === null || widgetPosition < 0 || widgetPosition > doc.length) {
      return { kind: "unmappable" };
    }

    const span = findColorSpanAtWidget(doc, widgetPosition);
    if (span !== null) {
      const map = buildRenderedSourceMap(span.inner, span.innerStart, {
        decodeNamedEntity: createNamedEntityDecoder(widget.ownerDocument),
      });
      if (widget.textContent !== map.text) {
        return { kind: "unmappable" };
      }

      const renderedOffset = renderedOffsetInWidget(widget, node, offset);
      if (renderedOffset === null || renderedOffset > map.text.length) {
        return { kind: "unmappable" };
      }

      const sourceOffset = map.offsets[renderedOffset];
      if (sourceOffset === undefined) {
        return { kind: "unmappable" };
      }
      return { kind: "mapped", offset: sourceOffset };
    }
  }

  const position = posAtDom(view, node, offset);
  if (position === null || position < 0 || position > doc.length) {
    return { kind: "failed" };
  }
  return { kind: "mapped", offset: position };
}

/**
 * 统一选区入口：CodeMirror 选区优先；为空时尝试 Live Preview 中的 DOM 选区。
 * DOM 路径只依赖运行时存在的 `editor.cm`，缺失时安全退回。
 */
export function resolveEditorSelection(editor: Editor): SelectionResolution {
  const cmSelection = readCmOffsets(editor);
  if (cmSelection.from < cmSelection.to) {
    return { kind: "selection", selection: cmSelection };
  }

  const view = getEditorView(editor);
  if (view === null) {
    return { kind: "none" };
  }

  const contentDom = view.contentDOM;
  const selection = contentDom?.ownerDocument.defaultView?.getSelection();
  if (
    contentDom === undefined ||
    contentDom === null ||
    selection === null ||
    selection === undefined ||
    selection.rangeCount === 0 ||
    selection.isCollapsed
  ) {
    return { kind: "none" };
  }

  const range = selection.getRangeAt(0);
  if (
    !contentDom.contains(range.startContainer) ||
    !contentDom.contains(range.endContainer)
  ) {
    return { kind: "none" };
  }

  const doc = editor.getValue();
  const start = mapEndpoint(view, doc, range.startContainer, range.startOffset);
  const end = mapEndpoint(view, doc, range.endContainer, range.endOffset);

  if (start.kind === "unmappable" || end.kind === "unmappable") {
    return { kind: "unmappable" };
  }
  if (start.kind === "failed" || end.kind === "failed") {
    return { kind: "none" };
  }
  if (start.offset >= end.offset) {
    return { kind: "none" };
  }

  return {
    kind: "selection",
    selection: { from: start.offset, to: end.offset },
  };
}
