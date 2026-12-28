import type { Plugin } from 'obsidian';

import { handleCheckboxChange, LineLookup } from './dom-helpers';
import { countCheckboxes } from './live-preview-helpers';

// Node type constants (for environments where Node is not globally defined)
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

/** Elements whose text must never be turned into checkboxes. */
const SKIP_SELECTOR = 'code, pre, .cm-editor, input, textarea';

/** Collects the text nodes of a cell that may contain checkbox patterns. */
export function candidateTextNodes(cell: HTMLElement): Text[] {
  const out: Text[] = [];
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === TEXT_NODE) {
        out.push(child as Text);
      } else if (child.nodeType === ELEMENT_NODE && !(child as Element).matches(SKIP_SELECTOR)) {
        walk(child);
      }
    }
  };
  walk(cell);
  return out;
}

export interface RenderCellCheckboxesOptions {
  cell: HTMLElement;
  cellIdx: number;
  counts: number[];
  srcLine: string;
  lineNum: LineLookup;
  file: any;
  plugin: Plugin;
  idx: number;
}

/**
 * Renders checkboxes and spans into a table cell based on its text content.
 * Preserves existing element nodes (links, etc.) and only processes text nodes outside of code.
 * A cell that does not show as many checkboxes as its source has stays as it is.
 * @param options - Rendering options and context
 * @param options.cell - The table cell element
 * @param options.cellIdx - The cell index in the row
 * @param options.counts - Array of checkbox counts per cell
 * @param options.srcLine - The source line for the row
 * @param options.lineNum - The line number in the file, or how to find it when it is needed
 * @param options.file - The file being modified
 * @param options.plugin - The plugin instance
 * @param options.idx - The index of the cell's first checkbox within the source line
 * @returns The index after the last rendered checkbox
 */
export function renderCellCheckboxes({
  cell,
  cellIdx,
  counts,
  srcLine,
  lineNum,
  file,
  plugin,
  idx
}: RenderCellCheckboxesOptions): number {
  let localIdx = 0;

  /**
   * Process a single text node, replacing checkbox patterns with actual checkboxes.
   * Returns an array of nodes (text nodes and checkbox elements) to replace the original.
   */
  const processTextNode = (textNode: Text): Node[] => {
    const text = textNode.textContent || '';
    const actions = renderCellCheckboxesPure(text);

    // If no checkboxes found, keep the original text node
    if (actions.length === 1 && actions[0].type === 'span') {
      return [textNode];
    }

    const fragment: Node[] = [];
    actions.forEach(action => {
      if (action.type === 'span') {
        fragment.push(document.createTextNode(action.text!));
      } else if (action.type === 'checkbox') {
        const globalIdx = idx + localIdx;
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.className = 'task-list-item-checkbox';
        box.checked = action.checked!;
        box.addEventListener('change', () => {
          handleCheckboxChange({ box, plugin, file, lineNum, idx: globalIdx });
        });
        fragment.push(box);
        localIdx++;
      }
    });
    return fragment;
  };

  const nodes = candidateTextNodes(cell);
  // Rendered text differs from source: leave the cell alone, a click could change something else.
  if (countCheckboxes(nodes.map(n => n.textContent || '')) !== (counts[cellIdx] ?? 0)) return idx;

  for (const node of nodes) {
    const replacements = processTextNode(node);
    if (replacements.length === 1 && replacements[0] === node) continue; // No change needed
    const parent = node.parentNode;
    if (!parent) continue;
    replacements.forEach(newNode => parent.insertBefore(newNode, node));
    parent.removeChild(node);
  }
  return idx + localIdx;
}

/**
 * Represents a render action for a table cell: either a span or a checkbox.
 * @typedef {Object} CheckboxRenderAction
 * @property {'span'|'checkbox'} type - The type of render action
 * @property {string} [text] - The text for a span
 * @property {boolean} [checked] - The checked state for a checkbox
 */
export interface CheckboxRenderAction {
  type: 'span' | 'checkbox';
  text?: string;
  checked?: boolean;
}

/**
 * Parses a cell's text and returns a sequence of render actions (spans and checkboxes).
 * @param text - The cell text to parse
 * @returns An array of CheckboxRenderAction objects
 */
export function renderCellCheckboxesPure(text: string): CheckboxRenderAction[] {
  const pattern = /\[( |x)\]/g;
  const matches = [...text.matchAll(pattern)];
  if (!matches.length) return [{ type: 'span', text }];
  let last = 0;
  const actions: CheckboxRenderAction[] = [];
  matches.forEach(match => {
    if (match.index! > last) {
      actions.push({ type: 'span', text: text.slice(last, match.index) });
    }
    actions.push({ type: 'checkbox', checked: match[0] === '[x]' });
    last = match.index! + match[0].length;
  });
  if (last < text.length) {
    actions.push({ type: 'span', text: text.slice(last) });
  }
  return actions;
}
