import { useLayoutEffect, type RefObject } from 'react';

const WINDOW_GAP = 8;

function insideWindow(at: number, size: number, windowSize: number): number {
  return Math.max(0, Math.min(at, windowSize - size - WINDOW_GAP));
}

/** Positions a fixed overlay via CSS custom properties (CSP-friendly), kept inside the window. */
export function useFixedPositionStyle(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  x: number,
  y: number,
): void {
  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    const node = ref.current;
    if (node === null) {
      return;
    }
    const top = insideWindow(y, node.offsetHeight, window.innerHeight);
    const left = insideWindow(x, node.offsetWidth, window.innerWidth);
    node.style.setProperty('--menu-top', `${String(top)}px`);
    node.style.setProperty('--menu-left', `${String(left)}px`);
  }, [open, ref, x, y]);
}
