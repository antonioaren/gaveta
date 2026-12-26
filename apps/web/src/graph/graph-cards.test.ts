import { expect, it } from 'vitest';
import { boardSize, estimateTextWidth, graphCard, truncateToWidth } from './graph-cards.ts';

const tenPerChar = (text: string): number => Array.from(text).length * 10;

it('keeps a title that fits and shortens one that does not', () => {
  expect(truncateToWidth('Sprint', 60, tenPerChar)).toBe('Sprint');
  const short = truncateToWidth('Sprint planning', 80, tenPerChar);
  expect(short).toBe('Sprint…');
  expect(tenPerChar(short)).toBeLessThanOrEqual(80);
});

it('never splits an emoji when it shortens a title', () => {
  expect(truncateToWidth('🗂🗂🗂🗂', 30, tenPerChar)).toBe('🗂🗂…');
});

it('makes the card wide enough for its icon, label and link count', () => {
  const card = graphCard('Project Map', 12, tenPerChar, false);
  expect(card.label).toBe('Project Map');
  expect(card.countX).toBeGreaterThanOrEqual(card.labelX + 110);
  expect(card.width).toBeGreaterThanOrEqual(card.countX + 20);
  expect(card.height).toBe(44);
});

it('uses smaller cards on a crowded board', () => {
  const title = 'A very long title that never fits on one card';
  const regular = graphCard(title, 3, tenPerChar, false);
  const compact = graphCard(title, 3, tenPerChar, true);
  expect(compact.width).toBeLessThan(regular.width);
  expect(compact.height).toBeLessThan(regular.height);
});

it('keeps the canvas size when the cards fit and grows the board when they do not', () => {
  const few = Array.from({ length: 6 }, () => ({ width: 180, height: 44 }));
  expect(boardSize(few, { width: 1100, height: 740 }, 14)).toEqual({ width: 1100, height: 740 });

  const many = Array.from({ length: 60 }, () => ({ width: 180, height: 44 }));
  const grown = boardSize(many, { width: 1000, height: 500 }, 14);
  expect(grown.width).toBeGreaterThan(1000);
  expect(grown.width / grown.height).toBeCloseTo(2, 1);
});

it('estimates wider text for wider letters when no canvas can measure it', () => {
  expect(estimateTextWidth('WWWW', 15)).toBeGreaterThan(estimateTextWidth('llll', 15));
});
