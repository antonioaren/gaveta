import type { ForceLayoutEdge, ForceLayoutPosition } from './force-layout.ts';
import { seededRandom } from './seeded-random.ts';

export interface LayoutBox {
  readonly key: string;
  readonly width: number;
  readonly height: number;
}

interface Board {
  readonly width: number;
  readonly height: number;
  readonly gap: number;
}

interface Point {
  x: number;
  y: number;
}

type Link = readonly [number, number];

const FORCE_ITERATIONS = 90;
const SEPARATION_PASSES = 240;
const LARGE_SEPARATION_PASSES = 60;

/**
 * Places boxes so that they do not overlap and stay on the board. Small graphs try several starts
 * and keep the clearest one; large graphs only separate the positions given in `start`.
 */
export function layoutCards(
  boxes: readonly LayoutBox[],
  edges: readonly ForceLayoutEdge[],
  board: Board,
  start: ReadonlyMap<string, ForceLayoutPosition> | null,
): Map<string, ForceLayoutPosition> {
  let best: Point[] = [];
  if (start !== null) {
    best = boxes.map((box) => ({ ...(start.get(box.key) ?? { x: 0, y: 0 }) }));
    evenOut(best, 'x');
    evenOut(best, 'y');
    spread(best, boxes, board);
    separate(best, boxes, board, LARGE_SEPARATION_PASSES);
  } else {
    const links = uniqueLinks(boxes, edges);
    let bestScore = Infinity;
    for (let attempt = 0; attempt < attemptsFor(boxes.length); attempt += 1) {
      const points = applyForces(boxes.length, links, board, attempt);
      spread(points, boxes, board);
      if (!separate(points, boxes, board, SEPARATION_PASSES)) {
        packRows(points, boxes, board);
      }
      const score = clutter(points, boxes, links, board);
      if (score < bestScore) {
        bestScore = score;
        best = points;
      }
    }
  }
  return new Map(boxes.map((box, index) => [box.key, best[index] ?? { x: 0, y: 0 }]));
}

function attemptsFor(count: number): number {
  if (count <= 40) {
    return 16;
  }
  return count <= 80 ? 4 : 1;
}

function uniqueLinks(boxes: readonly LayoutBox[], edges: readonly ForceLayoutEdge[]): Link[] {
  const indexOf = new Map(boxes.map((box, index) => [box.key, index]));
  const links = new Map<string, Link>();
  for (const edge of edges) {
    const from = indexOf.get(edge.from);
    const to = indexOf.get(edge.to);
    if (from === undefined || to === undefined || from === to) {
      continue;
    }
    const link: Link = from < to ? [from, to] : [to, from];
    links.set(link.join('-'), link);
  }
  return [...links.values()];
}

/** Fruchterman and Reingold forces, from a shuffled circle. */
function applyForces(
  count: number,
  links: readonly Link[],
  board: Board,
  attempt: number,
): Point[] {
  const random = seededRandom(count * 31 + attempt);
  const slots = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [slots[index], slots[other]] = [slots[other] ?? 0, slots[index] ?? 0];
  }
  const center = { x: board.width / 2, y: board.height / 2 };
  const points = slots.map((slot) => {
    const angle = (slot / count) * Math.PI * 2;
    return {
      x: center.x + Math.cos(angle) * board.width * 0.35,
      y: center.y + Math.sin(angle) * board.height * 0.35,
    };
  });
  const ideal = 0.75 * Math.sqrt((board.width * board.height) / Math.max(1, count));
  for (let iteration = 0; iteration < FORCE_ITERATIONS; iteration += 1) {
    const moves = points.map((point) => ({
      x: (center.x - point.x) * 0.08,
      y: (center.y - point.y) * 0.08,
    }));
    forEachPair(points, (a, b, i, j) => {
      const dx = a.x - b.x || 0.01;
      const dy = a.y - b.y || 0.01;
      const distance = dx * dx + dy * dy;
      // Without a reach, groups of notes with no links between them end up in opposite corners.
      if (distance > ideal * ideal * 6) {
        return;
      }
      const push = (ideal * ideal) / distance;
      shift(moves, i, dx * push, dy * push);
      shift(moves, j, -dx * push, -dy * push);
    });
    for (const [i, j] of links) {
      const a = points[i];
      const b = points[j];
      if (a === undefined || b === undefined) {
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const pull = Math.hypot(dx, dy) / ideal / 2;
      shift(moves, i, dx * pull, dy * pull);
      shift(moves, j, -dx * pull, -dy * pull);
    }
    const heat = (board.width / 8) * (1 - iteration / FORCE_ITERATIONS) + 1;
    for (const [index, move] of moves.entries()) {
      const length = Math.hypot(move.x, move.y) || 1;
      const step = Math.min(length, heat) / length;
      shift(points, index, move.x * step, move.y * step);
    }
  }
  return points;
}

function shift(points: Point[], index: number, dx: number, dy: number): void {
  const point = points[index];
  if (point !== undefined) {
    point.x += dx;
    point.y += dy;
  }
}

function forEachPair(
  points: readonly Point[],
  visit: (a: Point, b: Point, i: number, j: number) => void,
): void {
  for (const [i, a] of points.entries()) {
    for (let j = i + 1; j < points.length; j += 1) {
      const b = points[j];
      if (b !== undefined) {
        visit(a, b, i, j);
      }
    }
  }
}

/** Stretches the cloud over the board, but keeps a graph of few cards together in the middle. */
function spread(points: Point[], boxes: readonly LayoutBox[], board: Board): void {
  if (points.length < 2) {
    for (const point of points) {
      point.x = board.width / 2;
      point.y = board.height / 2;
    }
    return;
  }
  const maxWidth = Math.max(...boxes.map((box) => box.width));
  const maxHeight = Math.max(...boxes.map((box) => box.height));
  const cells = Math.sqrt(points.length);
  const spanX = Math.min(board.width - maxWidth - board.gap * 2, cells * (maxWidth + 90));
  const spanY = Math.min(board.height - maxHeight - board.gap * 2, cells * (maxHeight + 200));
  stretch(points, 'x', board.width / 2, Math.max(0, spanX));
  stretch(points, 'y', board.height / 2, Math.max(0, spanY));
}

function stretch(points: Point[], axis: 'x' | 'y', center: number, span: number): void {
  const values = points.map((point) => point[axis]);
  const min = Math.min(...values);
  const extent = Math.max(...values) - min;
  for (const point of points) {
    const share = extent < 1 ? 0.5 : (point[axis] - min) / extent;
    point[axis] = center + (share - 0.5) * span;
  }
}

/** Replaces positions by their order: the dense middle of a big graph opens up on the way out. */
function evenOut(points: Point[], axis: 'x' | 'y'): void {
  const order = [...points].sort((a, b) => a[axis] - b[axis]);
  for (const [rank, point] of order.entries()) {
    point[axis] = rank;
  }
}

/** Pushes overlapping boxes apart. Returns false when some still overlap after `passes`. */
function separate(
  points: Point[],
  boxes: readonly LayoutBox[],
  board: Board,
  passes: number,
): boolean {
  const cellWidth = Math.max(1, ...boxes.map((box) => box.width)) + board.gap;
  const cellHeight = Math.max(1, ...boxes.map((box) => box.height)) + board.gap;
  for (let pass = 0; pass < passes; pass += 1) {
    keepInside(points, boxes, board);
    const moved = anyNearPair(points, cellWidth, cellHeight, (i, j) => {
      const a = points[i];
      const b = points[j];
      const boxA = boxes[i];
      const boxB = boxes[j];
      if (a === undefined || b === undefined || boxA === undefined || boxB === undefined) {
        return false;
      }
      const overX = (boxA.width + boxB.width) / 2 + board.gap - Math.abs(a.x - b.x);
      const overY = (boxA.height + boxB.height) / 2 + board.gap - Math.abs(a.y - b.y);
      if (overX <= 0.01 || overY <= 0.01) {
        return false;
      }
      // Boxes stuck against an edge need the long way out now and then.
      const alongX = pass % 8 === 7 ? overX >= overY : overX < overY;
      if (alongX) {
        const push = (overX / 2 + 0.1) * (a.x < b.x ? -1 : 1);
        a.x += push;
        b.x -= push;
      } else {
        const push = (overY / 2 + 0.1) * (a.y < b.y ? -1 : 1);
        a.y += push;
        b.y -= push;
      }
      return true;
    });
    if (!moved) {
      return true;
    }
  }
  keepInside(points, boxes, board);
  return false;
}

/** Visits every pair of close points. Returns whether any visit returned true. */
function anyNearPair(
  points: readonly Point[],
  cellWidth: number,
  cellHeight: number,
  visit: (i: number, j: number) => boolean,
): boolean {
  let any = false;
  const cells = new Map<string, number[]>();
  for (const [index, point] of points.entries()) {
    const column = Math.floor(point.x / cellWidth);
    const row = Math.floor(point.y / cellHeight);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (const other of cells.get(`${String(column + dx)}:${String(row + dy)}`) ?? []) {
          any = visit(other, index) || any;
        }
      }
    }
    const key = `${String(column)}:${String(row)}`;
    const cell = cells.get(key);
    if (cell === undefined) {
      cells.set(key, [index]);
    } else {
      cell.push(index);
    }
  }
  return any;
}

function keepInside(points: Point[], boxes: readonly LayoutBox[], board: Board): void {
  for (const [index, point] of points.entries()) {
    const box = boxes[index];
    const marginX = Math.min(board.width / 2, (box?.width ?? 0) / 2 + board.gap);
    const marginY = Math.min(board.height / 2, (box?.height ?? 0) / 2 + board.gap);
    point.x = Math.max(marginX, Math.min(board.width - marginX, point.x));
    point.y = Math.max(marginY, Math.min(board.height - marginY, point.y));
  }
}

/** Last resort on a full board: rows from top to bottom, each one ordered as the cloud was. */
function packRows(points: Point[], boxes: readonly LayoutBox[], board: Board): void {
  const rows: number[][] = [];
  let used = Infinity;
  const byHeight = points.map((_, index) => index);
  byHeight.sort((a, b) => (points[a]?.y ?? 0) - (points[b]?.y ?? 0));
  for (const index of byHeight) {
    const width = (boxes[index]?.width ?? 0) + board.gap;
    if (used + width > board.width - board.gap) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1)?.push(index);
    used += width;
  }
  for (const [rowIndex, row] of rows.entries()) {
    row.sort((a, b) => (points[a]?.x ?? 0) - (points[b]?.x ?? 0));
    const total = row.reduce((sum, index) => sum + (boxes[index]?.width ?? 0), 0);
    const space = (board.width - total) / (row.length + 1);
    let left = space;
    for (const index of row) {
      const width = boxes[index]?.width ?? 0;
      points[index] = {
        x: left + width / 2,
        y: ((rowIndex + 0.5) * board.height) / rows.length,
      };
      left += width + space;
    }
  }
}

/** Lines that run behind an unrelated card look like links to it, so they cost the most. */
function clutter(
  points: readonly Point[],
  boxes: readonly LayoutBox[],
  links: readonly Link[],
  board: Board,
): number {
  const diagonal = Math.hypot(board.width, board.height);
  let score = 0;
  for (const [index, [from, to]] of links.entries()) {
    const a = points[from];
    const b = points[to];
    if (a === undefined || b === undefined) {
      continue;
    }
    score += Math.hypot(a.x - b.x, a.y - b.y) / diagonal;
    for (const [other, point] of points.entries()) {
      const box = boxes[other];
      if (other !== from && other !== to && box !== undefined && crossesBox(a, b, point, box)) {
        score += 3;
      }
    }
    for (let next = index + 1; next < links.length; next += 1) {
      const [otherFrom, otherTo] = links[next] ?? [0, 0];
      const c = points[otherFrom];
      const d = points[otherTo];
      if (c !== undefined && d !== undefined && crossesLine(a, b, c, d)) {
        score += 0.5;
      }
    }
  }
  return score;
}

function side(a: Point, b: Point, p: Point): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function crossesLine(a: Point, b: Point, c: Point, d: Point): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function crossesBox(a: Point, b: Point, center: Point, box: LayoutBox): boolean {
  const left = center.x - box.width / 2;
  const right = center.x + box.width / 2;
  const top = center.y - box.height / 2;
  const bottom = center.y + box.height / 2;
  return (
    crossesLine(a, b, { x: left, y: top }, { x: right, y: bottom }) ||
    crossesLine(a, b, { x: left, y: bottom }, { x: right, y: top })
  );
}
