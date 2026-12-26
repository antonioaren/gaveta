// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { GraphNodeView } from '../api/types.ts';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { LocalGraph } from './LocalGraph.tsx';

afterEach(cleanup);

function note(index: number): GraphNodeView {
  return {
    id: `01M5HGV88000000000000000${String(index).padStart(2, '0')}`,
    title: `Linked note number ${String(index)}`,
    type: index % 2 === 0 ? 'doc' : 'todo',
    tags: [],
    path: `note-${String(index)}.html`,
    ghost: false,
  };
}

const nodes = Array.from({ length: 9 }, (_, index) => note(index));
const edges = nodes
  .slice(1)
  .map((node) => ({ from: 'note-0.html', to: node.path ?? '', rel: null }));

it('marks the current note and labels its neighbours without collisions', () => {
  renderWithI18n(
    <LocalGraph
      nodes={nodes}
      edges={edges}
      centerRef={nodes[0]?.id ?? null}
      onNavigate={vi.fn()}
    />,
    { locale: 'en' },
  );
  expect(document.querySelectorAll('.connections-graph__node--center')).toHaveLength(1);
  const labels = [...document.querySelectorAll('.connections-graph__label')];
  expect(labels).toHaveLength(9);
  const spots = labels.map((label) => ({
    x: Number(label.getAttribute('x')),
    y: Number(label.getAttribute('y')),
  }));
  for (const [index, a] of spots.entries()) {
    for (const b of spots.slice(index + 1)) {
      expect(Math.abs(a.y - b.y) >= 14 || Math.abs(a.x - b.x) >= 50).toBe(true);
    }
  }
});

it('opens a neighbour from its mark', async () => {
  const onNavigate = vi.fn();
  renderWithI18n(
    <LocalGraph nodes={nodes} edges={edges} centerRef={null} onNavigate={onNavigate} />,
    { locale: 'en' },
  );
  await userEvent.click(screen.getByRole('button', { name: 'Linked note number 3' }));
  expect(onNavigate).toHaveBeenCalledWith(
    nodes[3]?.id,
    'Linked note number 3',
    'note-3.html',
    nodes[3]?.id,
  );
});
