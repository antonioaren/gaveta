// @vitest-environment jsdom

import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useForceLayout } from './useForceLayout.ts';

const live = new Set<object>();
let started = 0;

class CountedWorker {
  onmessage = null;
  onerror = null;
  constructor() {
    started += 1;
    live.add(this);
  }
  postMessage(): void {
    // The layout itself is covered by force-layout.test.ts.
  }
  terminate(): void {
    live.delete(this);
  }
}

const NODES = [{ key: 'a' }, { key: 'b' }];

function Board({ board }: { readonly board: { width: number; height: number } | null }) {
  useForceLayout(NODES, [], board, 8);
  return null;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('REQ-GRAPH-04: starts one worker, with the first layout, and stops it on leaving', () => {
  vi.stubGlobal('Worker', CountedWorker);
  const view = (board: { width: number; height: number } | null) => (
    <StrictMode>
      <Board board={board} />
    </StrictMode>
  );
  const { rerender, unmount } = render(view(null));
  expect(started).toBe(0);
  rerender(view({ width: 400, height: 300 }));
  rerender(view({ width: 500, height: 300 }));
  expect(started).toBe(1);
  unmount();
  expect(live.size).toBe(0);
});
