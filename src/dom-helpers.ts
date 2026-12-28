/**
 * Creates a <span> element with the given text and appends it to the cell.
 * @param cell - The table cell element
 * @param text - The text to display inside the span
 * @returns void
 */
export function createSpanElement(cell: HTMLElement, text: string): void {
  cell.createEl('span', { text });
}

/**
 * Creates a checkbox input element, sets its state, and appends it to the cell.
 * @param cell - The table cell element
 * @param checked - Whether the checkbox is checked
 * @param onChange - Callback for change event
 * @returns The created checkbox element
 */
export function createCheckboxElement(cell: HTMLElement, checked: boolean, onChange: () => void): HTMLInputElement {
  const box = cell.createEl('input', { type: 'checkbox' }) as HTMLInputElement;
  box.className = 'task-list-item-checkbox';
  box.checked = checked;
  box.addEventListener('change', onChange);
  return box;
}

/** The number of a line, or a function that finds it in the current lines of the note (null if it is gone). */
export type LineLookup = number | ((lines: string[]) => number | null);

/**
 * Handles checkbox state changes and updates the corresponding markdown line.
 * @param params - Object containing box, plugin, file, lineNum, and idx
 * @returns Promise<void>
 */
export async function handleCheckboxChange({ box, plugin, file, lineNum, idx }: { box: HTMLInputElement, plugin: any, file: any, lineNum: LineLookup, idx: number }): Promise<void> {
  const vault = plugin?.app?.vault;
  if (!vault || typeof vault.process !== 'function') return; // require atomic API
  await vault.process(file, (data: string) => {
    const lines = data.split('\n'); // a \r stays at the end of its line, so the line endings are kept
    const found = typeof lineNum === 'number' ? lineNum : lineNum(data.split(/\r?\n/));
    if (found == null) box.checked = !box.checked; // the row is gone, so the click had no effect
    if (found == null || found >= lines.length) return data; // nothing to change
    const line = lines[found];
    const srcMatches = [...line.matchAll(/\[( |x)\]/g)];
    const mIdx = srcMatches[idx]?.index ?? -1;
    if (mIdx === -1) return data; // nothing to change
    const newState = box.checked ? '[x]' : '[ ]';
    lines[found] = line.substring(0, mIdx) + newState + line.substring(mIdx + 3);
    box.checked = newState === '[x]';
    return lines.join('\n');
  });
}
