// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Icon, NoteTypeIcon } from './Icon.tsx';
import { noteTypeIconName } from './note-type-icon.ts';

const SRC = join(import.meta.dirname, '..');

function sources(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join(directory, file));
}

describe('Material Symbols icons', () => {
  it('draws one path on the Material grid, hidden from assistive technology', () => {
    const { container } = render(<Icon name="search" size={24} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('viewBox')).toBe('0 -960 960 960');
    expect(svg?.getAttribute('width')).toBe('24');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelectorAll('path')).toHaveLength(1);
  });

  it.each([
    ['doc', 'description'],
    ['slides', 'slideshow'],
    ['todo', 'checklist'],
    ['dashboard', 'dashboard'],
    ['design', 'palette'],
    ['artifact', 'widgets'],
    [null, 'draft'],
  ] as const)('gives the %s note type its own icon', (type, name) => {
    expect(noteTypeIconName(type)).toBe(name);
  });

  it('colours a note type icon through a class, not an inline style', () => {
    const { container } = render(<NoteTypeIcon type="todo" />);
    const svg = container.querySelector('svg');
    expect(svg?.classList.contains('note-type-icon--todo')).toBe(true);
    expect(svg?.hasAttribute('style')).toBe(false);
  });

  it('is the only icon set in the app', () => {
    const offenders = sources(SRC).filter((file) =>
      readFileSync(file, 'utf8').includes('lucide-react'),
    );
    expect(offenders).toEqual([]);
  });
});
