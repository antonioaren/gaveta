import { expect, it } from 'vitest';
import { computeForceLayout, resolveLayoutIterations } from './force-layout.ts';

it('caps iterations for large graphs', () => {
  expect(resolveLayoutIterations(50)).toBe(48);
  expect(resolveLayoutIterations(500)).toBe(24);
  expect(resolveLayoutIterations(500, 10)).toBe(10);
});

it('places every node inside the viewport', () => {
  const nodes = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
  const edges = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
  ];
  const layout = computeForceLayout(nodes, edges, { width: 200, height: 160, maxIterations: 30 });
  for (const node of nodes) {
    const pos = layout.get(node.key);
    expect(pos).toBeDefined();
    expect(pos?.x).toBeGreaterThanOrEqual(16);
    expect(pos?.x).toBeLessThanOrEqual(184);
    expect(pos?.y).toBeGreaterThanOrEqual(16);
    expect(pos?.y).toBeLessThanOrEqual(144);
  }
});

it('completes layout for many nodes within iteration cap', () => {
  const count = 200;
  const nodes = Array.from({ length: count }, (_, index) => ({ key: `n${String(index)}` }));
  const edges = [{ from: 'n0', to: 'n1' }];
  const layout = computeForceLayout(nodes, edges, { width: 800, height: 600 });
  expect(layout.size).toBe(count);
});

interface Card {
  readonly key: string;
  readonly width: number;
  readonly height: number;
}

/** Same size as the demo vault: 16 notes, 45 links, card widths from 120 to 240 px. */
function demoSizedGraph(): {
  readonly nodes: Card[];
  readonly edges: { readonly from: string; readonly to: string }[];
} {
  const nodes = Array.from({ length: 16 }, (_, index) => ({
    key: `n${String(index)}`,
    width: 120 + ((index * 37) % 121),
    height: 44,
  }));
  const edges = Array.from({ length: 45 }, (_, index) => ({
    from: `n${String(index % 16)}`,
    to: `n${String((index * 7 + 3 + Math.floor(index / 16)) % 16)}`,
  }));
  return { nodes, edges };
}

function overlappingPairs(
  cards: readonly Card[],
  layout: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
): string[] {
  const pairs: string[] = [];
  for (const [index, a] of cards.entries()) {
    for (const b of cards.slice(index + 1)) {
      const pa = layout.get(a.key);
      const pb = layout.get(b.key);
      if (pa === undefined || pb === undefined) {
        throw new Error('card without position');
      }
      if (
        Math.abs(pa.x - pb.x) < (a.width + b.width) / 2 &&
        Math.abs(pa.y - pb.y) < (a.height + b.height) / 2
      ) {
        pairs.push(`${a.key}/${b.key}`);
      }
    }
  }
  return pairs;
}

function expectInside(
  cards: readonly Card[],
  layout: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
  width: number,
  height: number,
): void {
  for (const card of cards) {
    const pos = layout.get(card.key);
    expect(pos).toBeDefined();
    if (pos === undefined) {
      continue;
    }
    expect(pos.x - card.width / 2).toBeGreaterThanOrEqual(0);
    expect(pos.x + card.width / 2).toBeLessThanOrEqual(width);
    expect(pos.y - card.height / 2).toBeGreaterThanOrEqual(0);
    expect(pos.y + card.height / 2).toBeLessThanOrEqual(height);
  }
}

it.each([
  ['wide', 1120, 740],
  ['narrow', 560, 940],
])('REQ-GRAPH-04: no two cards overlap on a %s board of demo vault size', (_, width, height) => {
  const { nodes, edges } = demoSizedGraph();
  const layout = computeForceLayout(nodes, edges, { width, height });
  expect(overlappingPairs(nodes, layout)).toEqual([]);
  expectInside(nodes, layout, width, height);
});

it('spreads cards over most of the board', () => {
  const { nodes, edges } = demoSizedGraph();
  const layout = computeForceLayout(nodes, edges, { width: 1120, height: 740 });
  const xs = [...layout.values()].map((pos) => pos.x);
  const ys = [...layout.values()].map((pos) => pos.y);
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1120 * 0.6);
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(740 * 0.6);
});

it('gives the same card layout for the same graph', () => {
  const { nodes, edges } = demoSizedGraph();
  const first = computeForceLayout(nodes, edges, { width: 1120, height: 740 });
  const second = computeForceLayout(nodes, edges, { width: 1120, height: 740 });
  expect([...second.entries()]).toEqual([...first.entries()]);
});

it('separates cards that have no links and start at the same place', () => {
  const nodes = Array.from({ length: 30 }, (_, index) => ({
    key: `n${String(index)}`,
    width: 180,
    height: 34,
  }));
  const layout = computeForceLayout(nodes, [], { width: 900, height: 700 });
  expect(overlappingPairs(nodes, layout)).toEqual([]);
  expectInside(nodes, layout, 900, 700);
});

it('keeps 1000 sized markers inside the board with few overlaps', () => {
  const nodes = Array.from({ length: 1000 }, (_, index) => ({
    key: `n${String(index)}`,
    width: 18,
    height: 12,
  }));
  const edges = Array.from({ length: 1500 }, (_, index) => ({
    from: `n${String(index % 1000)}`,
    to: `n${String((index * 31 + 7) % 1000)}`,
  }));
  const layout = computeForceLayout(nodes, edges, { width: 1500, height: 1000, gap: 8 });
  expectInside(nodes, layout, 1500, 1000);
  expect(overlappingPairs(nodes, layout).length).toBeLessThan(20);
});
