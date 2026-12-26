import { useMemo } from 'react';
import type { GraphEdgeView, GraphNodeView } from '../api/types.ts';
import { graphNodeKey, viewerRefForGraphNode } from './graph-ref.ts';
import { layoutLocalGraph, layoutRing } from './layout-local-graph.ts';
import { useI18n } from '../i18n/useI18n.ts';

const WIDTH = 276;
const HEIGHT = 200;
const LABEL_LIMIT = 9;
const LABEL_CHARS = 16;
/** Half a label, so names near the side are not cut. */
const LABEL_HALF = 46;
const LABEL_HEIGHT = 24;

function isCenterNode(node: GraphNodeView, centerRef: string | null): boolean {
  return centerRef !== null && (node.id === centerRef || node.path === centerRef);
}

function labelY(nodeY: number): number {
  const fitsAbove = nodeY >= LABEL_HEIGHT;
  const fitsBelow = nodeY <= HEIGHT - LABEL_HEIGHT;
  const above = fitsAbove && (nodeY < HEIGHT / 2 || !fitsBelow);
  return above ? nodeY - 11 : nodeY + 20;
}

function shortLabel(label: string): string {
  return label.length > LABEL_CHARS ? `${label.slice(0, LABEL_CHARS - 1).trimEnd()}…` : label;
}

function nodeTypeClass(type: GraphNodeView['type'], ghost: boolean): string {
  if (ghost) {
    return 'connections-graph__node--ghost';
  }
  switch (type) {
    case 'slides':
      return 'connections-graph__node--slides';
    case 'todo':
      return 'connections-graph__node--todo';
    case 'dashboard':
      return 'connections-graph__node--dashboard';
    case 'design':
      return 'connections-graph__node--design';
    case 'artifact':
      return 'connections-graph__node--artifact';
    default:
      return 'connections-graph__node--doc';
  }
}

interface LocalGraphProps {
  readonly nodes: readonly GraphNodeView[];
  readonly edges: readonly GraphEdgeView[];
  readonly centerRef: string | null;
  readonly onNavigate: (ref: string, title: string, path: string, noteId: string | null) => void;
}

export function LocalGraph({ nodes, edges, centerRef, onNavigate }: LocalGraphProps) {
  const { t } = useI18n();
  const layout = useMemo(() => {
    if (nodes.length <= LABEL_LIMIT) {
      const center = nodes.find((node) => isCenterNode(node, centerRef));
      return layoutRing(
        nodes.map(graphNodeKey),
        center === undefined ? null : graphNodeKey(center),
        WIDTH,
        HEIGHT,
      );
    }
    const layoutNodes = nodes.map((node) => ({ key: graphNodeKey(node) }));
    const layoutEdges = edges.map((edge) => ({ from: edge.from, to: edge.to }));
    return layoutLocalGraph(layoutNodes, layoutEdges, WIDTH, HEIGHT);
  }, [nodes, edges, centerRef]);

  if (nodes.length === 0) {
    return <p className="connections__empty">{t('web.connections.graph.emptyNodes')}</p>;
  }

  return (
    <svg
      className="connections-graph"
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      role="img"
      aria-label={t('web.connections.graph.aria')}
    >
      {edges.map((edge, index) => {
        const from = layout.get(edge.from);
        const to = layout.get(edge.to);
        if (from === undefined || to === undefined) {
          return null;
        }
        return (
          <line
            key={`${edge.from}-${edge.to}-${String(index)}`}
            className="connections-graph__edge"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
          />
        );
      })}
      {nodes.map((node) => {
        const key = graphNodeKey(node);
        const pos = layout.get(key);
        if (pos === undefined) {
          return null;
        }
        const ref = viewerRefForGraphNode(node);
        const isCenter = isCenterNode(node, centerRef);
        const label = node.title.length > 0 ? node.title : key;
        return (
          <g key={key} className="connections-graph__node-group">
            <rect
              className={`connections-graph__node ${nodeTypeClass(node.type, node.ghost)}${isCenter ? ' connections-graph__node--center' : ''}`}
              x={pos.x - (isCenter ? 14 : 9)}
              y={pos.y - (isCenter ? 9 : 6)}
              width={isCenter ? 28 : 18}
              height={isCenter ? 18 : 12}
              rx={2}
              tabIndex={ref === null ? -1 : 0}
              role="button"
              aria-label={label}
              onClick={() => {
                if (ref === null) {
                  return;
                }
                const noteId = node.id !== null && node.id.length > 0 ? node.id : null;
                onNavigate(ref, node.title, node.path ?? ref, noteId);
              }}
              onKeyDown={(event) => {
                if (ref === null) {
                  return;
                }
                if (event.key !== 'Enter' && event.key !== ' ') {
                  return;
                }
                event.preventDefault();
                const noteId = node.id !== null && node.id.length > 0 ? node.id : null;
                onNavigate(ref, node.title, node.path ?? ref, noteId);
              }}
            />
            {nodes.length <= LABEL_LIMIT && !isCenter ? (
              <text
                className="connections-graph__label"
                x={Math.min(WIDTH - LABEL_HALF, Math.max(LABEL_HALF, pos.x))}
                y={labelY(pos.y)}
                aria-hidden="true"
              >
                {shortLabel(label)}
              </text>
            ) : null}
            <title>{label}</title>
          </g>
        );
      })}
    </svg>
  );
}
