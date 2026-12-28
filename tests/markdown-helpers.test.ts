import { describe, expect, it } from 'vitest';
import { findTable, getCheckboxCountsPerCell, getSourceLineFromContent } from '../src/markdown-helpers';

describe('getSourceLineFromContent', () => {
  it('returns the correct line for valid index', () => {
    expect(getSourceLineFromContent('a\nb\nc', 1)).toBe('b');
  });

  it('returns null for out-of-bounds index', () => {
    expect(getSourceLineFromContent('a\nb\nc', 5)).toBeNull();
    expect(getSourceLineFromContent('a\nb\nc', -1)).toBeNull();
  });

  it('returns null for empty content', () => {
    expect(getSourceLineFromContent('', 0)).toBeNull();
  });
});

describe('findTable', () => {
  const lines = [
    '> [!todo] Liste', '> ---', '> ```', '> |---|', '> ```', '> | a | b |', '> |---|---|', '> | - | - |', '>',
    '> > | c |', '> > |:-:|', '> > | [ ] |', '', '| d |', '|---|'
  ];

  it('finds every table of a section, but not in code or in its own rows', () => {
    const section = { lineStart: 0, lineEnd: 11 };
    expect(findTable(lines, section, 0)).toEqual({ lineStart: 5 });
    expect(findTable(lines, section, 1)).toEqual({ lineStart: 9 });
    expect(findTable(lines, section, 2)).toBeNull();
  });

  it('starts at the section and needs one', () => {
    expect(findTable(lines, { lineStart: 13 }, 0)).toEqual({ lineStart: 13 });
    expect(findTable(lines, { lineStart: 900 }, 0)).toBeNull();
    expect(findTable(lines, null, 0)).toBeNull();
  });
});

describe('getCheckboxCountsPerCell', () => {
  it('does not count the sign of a quote as a cell', () => {
    expect(getCheckboxCountsPerCell('> > | a | [ ] |')).toEqual([0, 1]);
  });
});
