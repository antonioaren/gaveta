import {
  computeForceLayout,
  type ForceLayoutEdge,
  type ForceLayoutNode,
  type ForceLayoutPosition,
} from '../graph/force-layout.ts';

export type { ForceLayoutEdge, ForceLayoutNode, ForceLayoutPosition };

/** Lightweight force layout for small local graphs (no external deps). */
export function layoutLocalGraph(
  nodes: readonly ForceLayoutNode[],
  edges: readonly ForceLayoutEdge[],
  width: number,
  height: number,
  iterations = 48,
): Map<string, ForceLayoutPosition> {
  return computeForceLayout(nodes, edges, { width, height, maxIterations: iterations });
}

/** Centre in the middle, the rest evenly on an ellipse, so a few labels never overlap. */
export function layoutRing(
  keys: readonly string[],
  centerKey: string | null,
  width: number,
  height: number,
): Map<string, ForceLayoutPosition> {
  const center = { x: width / 2, y: height / 2 };
  const around = keys.filter((key) => key !== centerKey);
  const positions = new Map<string, ForceLayoutPosition>();
  around.forEach((key, index) => {
    const angle = (index / around.length) * 2 * Math.PI - Math.PI / 2;
    positions.set(key, {
      x: center.x + Math.cos(angle) * width * 0.36,
      y: center.y + Math.sin(angle) * height * 0.36,
    });
  });
  if (centerKey !== null && keys.includes(centerKey)) {
    positions.set(centerKey, center);
  }
  return positions;
}
