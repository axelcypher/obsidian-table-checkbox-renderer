import { Plugin, MarkdownPostProcessorContext, TFile } from 'obsidian';
import { findTable, getCheckboxCountsPerCell, getSourceLineNumber, isSameRow } from './markdown-helpers';
import { getSourceLines } from './obsidian-helpers';
import { renderCellCheckboxes } from './render-cell-checkboxes';
import { livePreviewTableCheckboxes } from './live-preview';
import { firstCheckboxIndexOfCell } from './live-preview-helpers';

/**
 * Main plugin class for rendering interactive checkboxes in Markdown tables.
 */
export default class TableCheckboxRendererPlugin extends Plugin {
  async onload() {
    // Live Preview: clickable checkboxes inside rendered tables
    this.registerEditorExtension(livePreviewTableCheckboxes);

    // Reading view
    this.registerMarkdownPostProcessor(async (el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      el.querySelectorAll('table').forEach(async (table, tableIdx) => {
        const getSection = () => (typeof ctx.getSectionInfo === 'function' ? ctx.getSectionInfo(el) : null);
        const section = getSection();
        const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath) as TFile | null;
        if (!file || !section) return;
        const lines = await getSourceLines(this, file);
        if (!lines) return;
        const header = findTable(lines, section, tableIdx);
        const rows = Array.from(table.querySelectorAll('tr')).filter(row => row.querySelector('td'));
        rows.forEach((row, rowIdx) => {
          const srcLine = lines[getSourceLineNumber(header, rowIdx) ?? -1];
          if (!srcLine) return;
          // The note may have changed further up since then, so the row is looked up again for every click.
          const lineNum = (current: string[]) => {
            const found = getSourceLineNumber(findTable(current, getSection() ?? section, tableIdx), rowIdx);
            return found != null && isSameRow(current[found] ?? '', srcLine) ? found : null;
          };
          const counts = getCheckboxCountsPerCell(srcLine);
          row.querySelectorAll('td').forEach((cell, cellIdx) => {
            renderCellCheckboxes({
              cell,
              cellIdx,
              counts,
              srcLine,
              lineNum,
              file,
              plugin: this,
              idx: firstCheckboxIndexOfCell(counts, cellIdx)
            });
          });
        });
      });
    });
  }
}
