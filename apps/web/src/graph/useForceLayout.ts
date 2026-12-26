import { useEffect, useMemo, useRef, useState } from 'react';
import type { ForceLayoutEdge, ForceLayoutNode, ForceLayoutPosition } from './force-layout.ts';
import type { LayoutWorkerRequest, LayoutWorkerResponse } from './force-layout.worker.ts';

export interface BoardLayout {
  readonly positions: ReadonlyMap<string, ForceLayoutPosition>;
  /** Board the positions belong to; it can lag behind the canvas while a new one is computed. */
  readonly width: number;
  readonly height: number;
}

type LayoutRequest = Omit<LayoutWorkerRequest, 'id'>;

/** Lays out the board in a worker. A null board means that the canvas has no size yet. */
export function useForceLayout(
  nodes: readonly ForceLayoutNode[],
  edges: readonly ForceLayoutEdge[],
  board: { readonly width: number; readonly height: number } | null,
  gap: number,
): { readonly layout: BoardLayout | null; readonly computing: boolean } {
  const [layout, setLayout] = useState<BoardLayout | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);

  const serialized = useMemo(() => {
    if (board === null || nodes.length === 0) {
      return null;
    }
    const request: LayoutRequest = {
      nodes,
      edges: edges.map(({ from, to }) => ({ from, to })),
      width: board.width,
      height: board.height,
      gap,
    };
    return JSON.stringify(request);
  }, [nodes, edges, board, gap]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (serialized === null) {
      return;
    }
    // One worker for the whole view: replies to older requests are ignored, not cancelled.
    // It starts with the first layout, because a worker stopped while its script loads leaves
    // that request open, and strict mode mounts twice.
    const worker = (workerRef.current ??= new Worker(
      new URL('./force-layout.worker.ts', import.meta.url),
      { type: 'module' },
    ));
    const request = JSON.parse(serialized) as LayoutRequest;
    requestIdRef.current += 1;
    const id = requestIdRef.current;
    worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
      if (event.data.id !== id) {
        return;
      }
      setLayout({
        positions: new Map(event.data.positions.map(({ key, x, y }) => [key, { x, y }])),
        width: request.width,
        height: request.height,
      });
      setSettled(serialized);
    };
    worker.onerror = () => {
      setSettled(serialized);
    };
    const message: LayoutWorkerRequest = { id, ...request };
    worker.postMessage(message);
  }, [serialized]);

  return { layout, computing: serialized !== null && settled !== serialized };
}
