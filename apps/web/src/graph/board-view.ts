export interface BoardView {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

export const WHOLE_BOARD: BoardView = { x: 0, y: 0, zoom: 1 };

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

/** Zooms and keeps the point under the pointer in place. */
export function zoomAt(view: BoardView, factor: number, point: Point): BoardView {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
  const ratio = zoom / view.zoom;
  return {
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
    zoom,
  };
}

/** Pans just enough to show a whole box, given by its centre and size on the board. */
export function revealBox(view: BoardView, box: Point & Size, board: Size): BoardView {
  const move = (center: number, size: number, offset: number, limit: number): number => {
    const half = (size / 2 + 8) * view.zoom;
    const middle = center * view.zoom + offset;
    if (half * 2 > limit) {
      return offset + limit / 2 - middle;
    }
    return offset + Math.max(0, half - middle) - Math.max(0, middle + half - limit);
  };
  const x = move(box.x, box.width, view.x, board.width);
  const y = move(box.y, box.height, view.y, board.height);
  return x === view.x && y === view.y ? view : { ...view, x, y };
}
