// @vitest-environment jsdom
// Reading View from the rendered note to the changed file: a click changes its own checkbox and nothing else.
import { describe, expect, it } from 'vitest';
import { Vault } from 'obsidian';
import TableCheckboxRendererPlugin from '../src/main';
import { NOTE, renderTable, sections, STATES, switched, TEXTS } from './obsidian-view';

const PATH = 'Ordner/Übersicht.md';

/** Opens a note in Reading View. `click` clicks the n-th checkbox of the page. */
async function open(note: string) {
  const vault = Object.assign(new Vault(), {
    getAbstractFileByPath: (path: string) => (path in vault.data ? { path } : null),
    // Like Obsidian: reading, changing and writing a file is one step.
    process: async (file: any, change: (text: string) => string) => { vault.data[file.path] = change(vault.data[file.path]); }
  });
  vault.data[PATH] = note;
  let process: any;
  const plugin = new TableCheckboxRendererPlugin();
  plugin.registerMarkdownPostProcessor = (processor: any) => { process = processor; };
  plugin.app = { vault } as any;
  await plugin.onload();

  const page = document.createElement('div');
  document.body.replaceChildren(page);
  await Promise.all(sections(note).map(async (section, i) => {
    const el = document.createElement('div');
    const table = renderTable(section);
    if (table) el.append(table);
    page.append(el);
    // Like Obsidian: where the section is now, not where it was when it was rendered.
    const getSectionInfo = () => sections(vault.data[PATH])[i] ?? null;
    await process(el, { sourcePath: PATH, getSectionInfo });
  }));
  await settled();

  const boxes = () => Array.from(page.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  const click = async (n: number) => {
    boxes()[n].click();
    await settled();
  };
  return { page, vault, boxes, click, text: () => vault.data[PATH] };
}

/** Lets pending reads and writes of the vault finish. */
const settled = () => new Promise(done => setImmediate(done));

describe('Reading View', () => {
  it('shows a checkbox for every [ ] and [x] in table cells, and nowhere else', async () => {
    const { page, boxes } = await open(NOTE);
    expect(boxes().map(b => b.checked)).toEqual(STATES);
    expect(Array.from(page.querySelectorAll('table')).map(t => t.textContent)).toEqual(TEXTS);
  });

  it('changes exactly the clicked checkbox in the file, and back again', async () => {
    const { click, text } = await open(NOTE);
    for (const n of STATES.keys()) {
      await click(n);
      expect(text(), `checkbox ${n}`).toBe(switched(NOTE, n));
      await click(n);
      expect(text()).toBe(NOTE);
    }
  });

  it('keeps both of two quick clicks', async () => {
    const { boxes, text } = await open(NOTE);
    boxes()[0].click();
    boxes()[8].click();
    await settled();
    expect(text()).toBe(switched(switched(NOTE, 0), 8));
  });

  it('finds the right checkbox next to links and escaped pipes', async () => {
    const note = '| a | b | c | d |\n|---|---|---|---|\n| [[Ziel\\|Alias]] | x \\| y [ ] | [Seite](https://example.test/a) [x] | [ ] |';
    for (let n = 0; n < 3; n++) {
      const { page, click, text } = await open(note);
      expect(Array.from(page.querySelectorAll('a')).map(a => a.textContent)).toEqual(['Alias', 'Seite']);
      await click(n);
      expect(text()).toBe(switched(note, n));
    }
  });

  it('leaves the text alone if the place in the file is unknown', async () => {
    const { vault } = await open(NOTE);
    const el = document.createElement('div');
    const cell = '| a |\n|---|\n| [ ] |';
    for (const ctx of [
      { sourcePath: PATH, getSectionInfo: () => null },
      { sourcePath: PATH },
      { sourcePath: 'gelöscht.md', getSectionInfo: () => ({ lineStart: 0 }) },
      { sourcePath: PATH, getSectionInfo: () => ({ lineStart: 900 }) }
    ]) {
      const plugin = new TableCheckboxRendererPlugin();
      plugin.registerMarkdownPostProcessor = (processor: any) => processor(el, ctx);
      plugin.app = { vault } as any;
      el.replaceChildren(renderTable(sections(cell)[0])!);
      await plugin.onload();
      await settled();
      expect(el.querySelector('td')!.innerHTML).toBe('[ ]');
    }
  });

  it('changes nothing if the row no longer exists', async () => {
    const { vault, click, text } = await open(NOTE);
    vault.data[PATH] = 'neu\n';
    await click(0);
    expect(text()).toBe('neu\n');
  });

  // The API says: "Only call this function right before you need this information to get the most up-to-date version."
  it.fails('BUG TC-1: after a change further up, a click changes a checkbox in another row', async () => {
    const { vault, click, text } = await open(NOTE);
    const changed = NOTE.replace('- [ ] keine Tabelle\n', '- [ ] keine Tabelle\n- [ ] neu\n');
    vault.data[PATH] = changed;
    await click(2);
    expect(text()).toBe(switched(changed, 2));
  });

  it.fails('BUG TC-2: in a table inside a callout, a click changes the row above', async () => {
    const note = '> [!todo] Liste\n> | Aufgabe | fertig |\n> | --- | --- |\n> | eins | [ ] |\n> | zwei | [ ] |';
    const { click, text } = await open(note);
    await click(1);
    expect(text()).toBe(switched(note, 1));
  });

  it.fails('BUG TC-4: the first click turns all Windows line endings of the note into Unix ones', async () => {
    const note = NOTE.replace(/\n/g, '\r\n');
    const { click, text } = await open(note);
    await click(0);
    expect(text()).toBe(switched(note, 0));
  });

  // README: inline code and text that does not match the source are left untouched
  it.fails('BUG TC-5: inline code becomes a checkbox', async () => {
    const { page } = await open('| a | b |\n|---|---|\n| schreibe `[ ]` | [x] |');
    expect(page.querySelector('code')!.innerHTML).toBe('[ ]');
  });

  it.fails('BUG TC-5: a link named x before the checkbox takes its click', async () => {
    const note = '| a | b |\n|---|---|\n| [x](https://example.test/a) | [x] |';
    const { click, text } = await open(note);
    await click(0);
    expect(text()).toBe('| a | b |\n|---|---|\n| [x](https://example.test/a) | [ ] |');
  });
});
