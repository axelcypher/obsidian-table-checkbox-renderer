// How Obsidian shows a note: its sections, and a table as cells with links, bold text and inline code.

export interface Section {
  lineStart: number;
  lineEnd: number;
  lines: string[];
}

/** The blocks of a note (separated by blank lines) with their line numbers. A callout is one section. */
export function sections(note: string): Section[] {
  const found: Section[] = [];
  note.split(/\r?\n/).forEach((line, i) => {
    const last = found[found.length - 1];
    if (!line.trim()) return;
    if (last?.lineEnd === i - 1) {
      last.lines.push(line);
      last.lineEnd = i;
    } else {
      found.push({ lineStart: i, lineEnd: i, lines: [line] });
    }
  });
  return found;
}

const inline = (text: string): string => text
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '<a class="internal-link">$1</a>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

/** Renders the table of a section, or returns null if the section has none. */
export function renderTable(section: Section): HTMLTableElement | null {
  const lines = section.lines.map(line => line.replace(/^> ?/, ''));
  const delimiter = lines.findIndex(line => /^\|?[\s:|-]+\|?$/.test(line) && line.includes('---'));
  if (delimiter < 1 || lines[0].startsWith('```')) return null;
  const table = document.createElement('table');
  lines.slice(delimiter - 1).forEach((line, i) => {
    if (i === 1) return;
    const row = table.insertRow();
    // A pipe inside a cell is written as \|
    const cells = line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/);
    for (const cell of cells) {
      const el = document.createElement(i === 0 ? 'th' : 'td');
      el.innerHTML = inline(cell.trim().replace(/\\\|/g, '|'));
      row.append(el);
    }
  });
  return table;
}

/** The note with the n-th checkbox of its tables switched, everything else as it was. */
export function switched(note: string, n: number): string {
  const lines = note.split('\n');
  let i = 0;
  for (const section of sections(note).filter(renderTable)) {
    for (let l = section.lineStart; l <= section.lineEnd; l++) {
      lines[l] = lines[l].replace(/\[( |x)\]/g, (box, state) => (i++ !== n ? box : state === 'x' ? '[ ]' : '[x]'));
    }
  }
  return lines.join('\n');
}

/** Tasks outside of tables, equal rows in one table and across tables, several checkboxes in a cell, a table as code. */
export const NOTE = `---
status: offen
---
# Übersicht

- [ ] keine Tabelle
- [x] auch nicht

| Aufgabe | Mo | Di |
| --- | :-: | --- |
| Öl prüfen | [ ] | [x] |
| Öl prüfen | [ ] | [x] |
| früh [x] spät [ ] | | **[ ] bald** |

\`\`\`
| Aufgabe | Mo | Di |
| --- | :-: | --- |
| Öl prüfen | [ ] | [x] |
\`\`\`

| Aufgabe | Mo | Di |
| --- | :-: | --- |
| Öl prüfen | [ ] | [x] |
| [x] nur hier | | |

Ende [ ]
`;
export const STATES = [false, true, false, true, true, false, false, false, true, true];
/** What the tables say besides their checkboxes */
export const TEXTS = sections(NOTE).map(renderTable).map(t => t?.textContent?.replace(/\[[ x]\]/g, '')).filter(Boolean);
