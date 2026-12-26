import { expect, it } from 'vitest';
import { layoutLocalGraph, layoutRing } from './layout-local-graph.ts';

it('places every node inside the viewport', () => {
  const nodes = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
  const edges = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
  ];
  const layout = layoutLocalGraph(nodes, edges, 200, 160, 30);
  for (const node of nodes) {
    const pos = layout.get(node.key);
    expect(pos).toBeDefined();
    expect(pos?.x).toBeGreaterThanOrEqual(16);
    expect(pos?.x).toBeLessThanOrEqual(184);
    expect(pos?.y).toBeGreaterThanOrEqual(16);
    expect(pos?.y).toBeLessThanOrEqual(144);
  }
});

it('puts the open note in the middle and keeps its neighbours apart', () => {
  const keys = ['open', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const layout = layoutRing(keys, 'open', 276, 200);
  expect(layout.get('open')).toEqual({ x: 138, y: 100 });
  const placed = [...layout.values()];
  expect(placed).toHaveLength(keys.length);
  for (const [index, first] of placed.entries()) {
    for (const second of placed.slice(index + 1)) {
      expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThan(40);
    }
  }
});
