import { expect, it } from 'vitest';
import { revealBox, WHOLE_BOARD, zoomAt } from './board-view.ts';

const board = { width: 1000, height: 600 };

it('keeps the point under the pointer in place while zooming', () => {
  const view = zoomAt({ x: 20, y: -10, zoom: 1.5 }, 1.2, { x: 300, y: 200 });
  const boardX = (300 - 20) / 1.5;
  expect(boardX * view.zoom + view.x).toBeCloseTo(300);
  expect(zoomAt(WHOLE_BOARD, 100, { x: 0, y: 0 }).zoom).toBe(4);
  expect(zoomAt(WHOLE_BOARD, 0.001, { x: 0, y: 0 }).zoom).toBe(0.25);
});

it('does not move when the focused card is already in view', () => {
  const box = { x: 500, y: 300, width: 200, height: 44 };
  expect(revealBox(WHOLE_BOARD, box, board)).toBe(WHOLE_BOARD);
});

it('pans until a card outside the view is fully visible', () => {
  const box = { x: 900, y: 40, width: 200, height: 44 };
  const view = revealBox({ x: 0, y: -200, zoom: 2 }, box, board);
  const left = (box.x - box.width / 2) * view.zoom + view.x;
  const top = (box.y - box.height / 2) * view.zoom + view.y;
  expect(left).toBeGreaterThanOrEqual(0);
  expect(left + box.width * view.zoom).toBeLessThanOrEqual(board.width);
  expect(top).toBeGreaterThanOrEqual(0);
});
