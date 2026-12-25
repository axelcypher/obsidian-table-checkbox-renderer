// @vitest-environment jsdom
// Live Preview in a real CodeMirror editor. Tables are widgets like in Obsidian and are redrawn when their text changes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorState, Extension, StateField, Transaction } from '@codemirror/state';
import { Decoration, DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import TableCheckboxRendererPlugin from '../src/main';
import { NOTE, renderTable, sections, STATES, switched, TEXTS } from './obsidian-view';

class TableWidget extends WidgetType {
  constructor(readonly lines: string[]) { super(); }
  eq(other: TableWidget) { return other.lines.join('\n') === this.lines.join('\n'); }
  ignoreEvent() { return false; }
  toDOM() {
    const el = document.createElement('div');
    el.className = 'cm-embed-block cm-table-widget';
    el.append(renderTable({ lineStart: 0, lineEnd: 0, lines: this.lines })!);
    return el;
  }
}

const drawTables = ({ doc }: EditorState): DecorationSet => Decoration.set(
  sections(doc.toString())
    .filter(renderTable)
    .map(s => Decoration.replace({ widget: new TableWidget(s.lines), block: true }).range(doc.line(s.lineStart + 1).from, doc.line(s.lineEnd + 1).to))
);
const tables = StateField.define<DecorationSet>({
  create: drawTables,
  update: (drawn, tr) => (tr.docChanged ? drawTables(tr.state) : drawn),
  provide: field => EditorView.decorations.from(field)
});

// jsdom has no layout, CodeMirror asks for the size of its text.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;

let frames: (() => void)[] = [];
let editors: EditorView[] = [];
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
});
afterEach(() => {
  editors.forEach(e => e.destroy());
  editors = [];
  frames = [];
  vi.unstubAllGlobals();
});

/** Lets the page notice changes and draw the next frame. */
async function frame() {
  await Promise.resolve();
  frames.splice(0).forEach(run => run());
  await Promise.resolve();
}

/** Opens a note in Live Preview with the plugin switched on. */
async function open(note: string) {
  const registered: Extension[] = [];
  const plugin = new TableCheckboxRendererPlugin();
  plugin.registerEditorExtension = extension => { registered.push(extension); };
  await plugin.onload();

  const changes: Transaction[] = [];
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc: note,
      extensions: [tables, registered, EditorView.updateListener.of(u => {
        changes.push(...u.transactions.filter(tr => tr.docChanged));
      })]
    })
  });
  editors.push(view);
  await frame();
  const boxes = () => Array.from(view.contentDOM.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  const click = async (box: HTMLElement) => {
    box.click();
    await frame();
  };
  return { view, boxes, click, changes, text: () => view.state.doc.toString() };
}

describe('Live Preview', () => {
  it('shows a checkbox for every [ ] and [x] in table cells, and nowhere else', async () => {
    const { view, boxes } = await open(NOTE);
    expect(boxes().map(b => b.checked)).toEqual(STATES);
    expect(boxes().every(b => b.closest('td'))).toBe(true);
    expect(Array.from(view.contentDOM.querySelectorAll('table')).map(t => t.textContent)).toEqual(TEXTS);
    expect(view.contentDOM.textContent).toContain('- [ ] keine Tabelle');
  });

  it('changes exactly the clicked checkbox, in one step, and shows the new state', async () => {
    const { boxes, click, changes, text } = await open(NOTE);
    for (const n of STATES.keys()) {
      await click(boxes()[n]);
      expect(text(), `checkbox ${n}`).toBe(switched(NOTE, n));
      expect(boxes().map(b => b.checked)).toEqual(STATES.map((state, i) => (i === n ? !state : state)));
      await click(boxes()[n]);
      expect(text()).toBe(NOTE);
    }
    expect(changes).toHaveLength(2 * STATES.length);
    expect(changes.every(tr => tr.isUserEvent('input'))).toBe(true);
  }, 30_000);

  it('still finds its own row after a change further up', async () => {
    const { view, boxes, click, text } = await open(NOTE);
    const box = boxes()[8];
    view.dispatch({ changes: { from: NOTE.indexOf('- [ ] keine'), insert: '- [ ] neu\n\n| x | y |\n|---|---|\n| [ ] | [ ] |\n\n' } });
    const changed = text();
    await click(box);
    expect(text()).toBe(switched(changed, 10));
  });

  it('leaves inline code alone and counts it for the checkboxes after it', async () => {
    const note = '| a | b |\n|---|---|\n| schreibe `[ ]` | [ ] [x] |';
    const { view, boxes, click, text } = await open(note);
    expect(view.contentDOM.querySelector('td')!.innerHTML).toBe('schreibe <code>[ ]</code>');
    expect(boxes()).toHaveLength(2);
    await click(boxes()[1]);
    expect(text()).toBe('| a | b |\n|---|---|\n| schreibe `[ ]` | [ ] [ ] |');
  });

  it('leaves a cell alone if its text does not show every checkbox of the source', async () => {
    const note = '| a | b | c |\n|---|---|---|\n| [x](https://example.test/a) | `[ ]` heißt offen [x] | [x] |';
    const { view, boxes, click, text } = await open(note);
    expect(Array.from(view.contentDOM.querySelectorAll('td')).slice(0, 2).map(td => td.textContent)).toEqual(['x', '[ ] heißt offen [x]']);
    expect(boxes()).toHaveLength(1);
    await click(boxes()[0]);
    expect(text()).toBe(note.replace(/\[x\] \|$/, '[ ] |'));
  });

  it('leaves a cell alone while it is edited, and shows its checkbox again afterwards', async () => {
    const { view, boxes } = await open('| a | b |\n|---|---|\n| [ ] | [ ] |');
    const cell = view.contentDOM.querySelector('td')!;
    cell.innerHTML = '<div class="cm-editor"><div class="cm-line">[ ]</div></div>';
    await frame();
    expect(cell.textContent).toBe('[ ]');
    expect(boxes()).toHaveLength(1);
    cell.innerHTML = '[ ]';
    await frame();
    expect(boxes()).toHaveLength(2);
  });

  it('leaves the tables of another editor inside the note alone', async () => {
    const { view } = await open('| a |\n|---|\n| [ ] |');
    const cell = view.contentDOM.querySelector('td')!;
    cell.innerHTML = '<div class="cm-editor"><div class="cm-table-widget"><table><tr><td>[ ]</td></tr></table></div></div>';
    await frame();
    expect(cell.querySelector('td')!.innerHTML).toBe('[ ]');
  });

  it('leaves a table alone if its rows can not be found, like in a callout', async () => {
    const { view, boxes } = await open('> [!todo] Liste\n> | a | b |\n> | --- | --- |\n> | [ ] | [ ] |\n> | [x] | [x] |');
    expect(boxes()).toHaveLength(0);
    expect(Array.from(view.contentDOM.querySelectorAll('td')).map(td => td.innerHTML)).toEqual(['[ ]', '[ ]', '[x]', '[x]']);
  });

  it('keeps the press on a checkbox from opening the cell for editing', async () => {
    const { view, boxes } = await open(NOTE);
    const seen = vi.fn();
    for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click']) {
      view.contentDOM.addEventListener(type, seen);
      const event = new Event(type, { bubbles: true, cancelable: true });
      boxes()[0].dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
    expect(seen).not.toHaveBeenCalled();
  });

  it.fails('BUG TC-3: next to a link with an alias, a click changes the wrong checkbox', async () => {
    const note = '| Aufgabe | Mo | Di |\n|---|---|---|\n| [[Ziel\\|Alias]] | [ ] | [ ] |';
    const { view, boxes, click, text } = await open(note);
    await click(view.contentDOM.querySelector('td:last-child input')!);
    expect(text()).toBe(switched(note, 1));
    expect(boxes()).toHaveLength(2);
  });
});
