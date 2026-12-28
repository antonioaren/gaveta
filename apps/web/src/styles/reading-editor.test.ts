import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_THEME_CSS } from '@gaveta/core';
import { expect, it } from 'vitest';

const editorCss = readFileSync(join(import.meta.dirname, 'reading-view.css'), 'utf8');

/** Attribute selector and value for every reading override of one custom property. */
function overrides(css: string, property: string): string[] {
  return [
    ...css.matchAll(
      new RegExp(`html((?:\\[data-reading-[^\\]]+\\])+)[^{},]*\\{\\s*${property}: ([^;]+);`, 'g'),
    ),
  ]
    .map((match) => `${match[1] ?? ''} ${match[2] ?? ''}`)
    .sort();
}

it.each([
  ['--measure', '--measure', 5],
  ['--font-size-base', '--editor-size', 6],
])('gives the visual editor the same %s as the note', (theme, editor, count) => {
  const expected = overrides(DEFAULT_THEME_CSS, theme);
  expect(expected).toHaveLength(count);
  expect(overrides(editorCss, editor)).toEqual(expected);
});
