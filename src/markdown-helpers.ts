import { isTableDelimiterLine } from './live-preview-helpers';

/** Removes the `>` that quotes and callouts put in front of a line. */
function withoutQuote(line: string): string {
  return line.replace(/^(\s*>)+/, '');
}

/**
 * Finds the header row of a table within a section. The section of a callout or quote starts before its table.
 * @param lines - The lines of the whole note
 * @param section - Where the section is in the note
 * @param tableIdx - Which table of the section (zero-based)
 * @returns The header row as the start of a section, or null if there is no such table
 */
export function findTable(
  lines: string[],
  section: { lineStart: number; lineEnd?: number } | null,
  tableIdx: number
): { lineStart: number } | null {
  if (!section) return null;
  const end = Math.min(section.lineEnd ?? lines.length - 1, lines.length - 1);
  let fence: string | null = null;
  let inTable = false;
  for (let i = section.lineStart; i <= end; i++) {
    const line = withoutQuote(lines[i]).trim();
    const mark = line.match(/^(`{3,}|~{3,})/)?.[0] ?? null;
    if (fence) {
      if (mark?.startsWith(fence)) fence = null;
    } else if (mark) {
      fence = mark;
      inTable = false;
    } else if (inTable) {
      inTable = line.includes('|');
    } else if (line.includes('|') && isTableDelimiterLine(line)) {
      if (tableIdx-- === 0) return { lineStart: i - 1 };
      inTable = true;
    }
  }
  return null;
}

/** Returns true if two source lines are the same row, whatever the state of their checkboxes. */
export function isSameRow(a: string, b: string): boolean {
  const plain = (line: string) => line.replace(/\[( |x)\]/g, '[ ]');
  return plain(a) === plain(b);
}

/**
 * Returns the number of checkboxes in each cell of a markdown table row.
 * @param line - The markdown table row as a string
 * @returns An array of checkbox counts per cell
 */
export function getCheckboxCountsPerCell(line: string): number[] {
  line = withoutQuote(line);
  // An escaped pipe, like in [[Note\|Alias]], belongs to its cell
  const cells = line.replace(/\\\|/g, '  ').split('|');
  if (cells.length > 1 && !cells[0].trim()) cells.shift();
  if (cells.length > 1 && !cells[cells.length - 1].trim()) cells.pop();
  return cells.map(cell => (cell.match(/\[( |x)\]/g) || []).length);
}

/**
 * Returns the source line number for a table row, given section info and data row index.
 * @param section - The section info object with lineStart
 * @param row - The data row index (counting only rows with `<td>` elements, zero-based)
 * @returns The source line number or null if section is null
 */
export function getSourceLineNumber(section: { lineStart: number } | null, row: number): number | null {
  if (!section) return null;
  return section.lineStart + row + 2;
}

/**
 * Returns the line at the given index from the content, or null if out of bounds.
 * @param content - The full file content as a string
 * @param idx - The line index
 * @returns The line at the given index, or null if out of bounds
 */
export function getSourceLineFromContent(content: string, idx: number): string | null {
  if (!content) return null;
  const lines = content.split(/\r?\n/);
  return idx >= 0 && idx < lines.length ? lines[idx] : null;
}
