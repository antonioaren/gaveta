import { useMemo, useState } from 'react';
import type { GraphEdgeView, GraphNodeView } from '../api/types.ts';
import { boardSize, estimateTextWidth, truncateToWidth } from '../graph/graph-cards.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { graphNodeKey, viewerRefForGraphNode } from './graph-ref.ts';
import { layoutLocalGraph } from './layout-local-graph.ts';

const WIDTH = 276;
const MIN_HEIGHT = 194;
const LABEL_FONT_SIZE = 12;
const LABEL_MAX_WIDTH = 104;
const LABEL_HEIGHT = 16;
/** With more notes than this only the current and the active note keep a label. */
const LABEL_NODE_LIMIT = 16;
const GAP = 8;

const measure = (text: string): number => estimateTextWidth(text, LABEL_FONT_SIZE);

interface LocalGraphProps {
  readonly nodes: readonly GraphNodeView[];
  readonly edges: readonly GraphEdgeView[];
  readonly centerRef: string | null;
  readonly onNavigate: (ref: string, title: string, path: string, noteId: string | null) => void;
}

export function LocalGraph({ nodes, edges, centerRef, onNavigate }: LocalGraphProps) {
  const { t } = useI18n();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const labelled = nodes.length <= LABEL_NODE_LIMIT;

  const marks = useMemo(
    () =>
      nodes.map((node) => {
        const key = graphNodeKey(node);
        const title = node.title.length > 0 ? node.title : key;
        const isCenter = centerRef !== null && (node.id === centerRef || node.path === centerRef);
        const label = truncateToWidth(title, LABEL_MAX_WIDTH, measure);
        const mark = isCenter ? { width: 28, height: 18 } : { width: 18, height: 12 };
        return {
          key,
          node,
          title,
          label,
          isCenter,
          mark,
          width: labelled ? Math.max(mark.width, measure(label)) : mark.width,
          height: labelled ? mark.height + LABEL_HEIGHT : mark.height,
        };
      }),
    [nodes, centerRef, labelled],
  );
  const { layout, height } = useMemo(() => {
    const grown = boardSize(marks, { width: WIDTH, height: MIN_HEIGHT }, GAP);
    const boardHeight = Math.round((grown.width * grown.height) / WIDTH);
    return {
      height: boardHeight,
      layout: layoutLocalGraph(marks, edges, WIDTH, boardHeight, undefined, GAP),
    };
  }, [marks, edges]);

  if (nodes.length === 0) {
    return <p className="connections__empty">{t('web.connections.graph.emptyNodes')}</p>;
  }

  const open = (node: GraphNodeView): void => {
    const ref = viewerRefForGraphNode(node);
    if (ref === null) {
      return;
    }
    const noteId = node.id !== null && node.id.length > 0 ? node.id : null;
    onNavigate(ref, node.title, node.path ?? ref, noteId);
  };

  return (
    <svg
      className="connections-graph"
      viewBox={`0 0 ${String(WIDTH)} ${String(height)}`}
      role="group"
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
            y1={from.y - (labelled ? LABEL_HEIGHT / 2 : 0)}
            x2={to.x}
            y2={to.y - (labelled ? LABEL_HEIGHT / 2 : 0)}
          />
        );
      })}
      {marks.map(({ key, node, title, label, isCenter, mark, height: boxHeight }) => {
        const position = layout.get(key);
        if (position === undefined) {
          return null;
        }
        const top = position.y - boxHeight / 2;
        const labelHalf = measure(label) / 2;
        const labelX = Math.max(labelHalf, Math.min(WIDTH - labelHalf, position.x));
        const kind = node.ghost ? 'ghost' : (node.type ?? 'doc');
        return (
          <g
            key={key}
            className={`connections-graph__node connections-graph__node--${kind}${isCenter ? ' connections-graph__node--center' : ''}`}
            tabIndex={viewerRefForGraphNode(node) === null ? -1 : 0}
            role="button"
            aria-label={title}
            onMouseEnter={() => {
              setActiveKey(key);
            }}
            onMouseLeave={() => {
              setActiveKey(null);
            }}
            onFocus={() => {
              setActiveKey(key);
            }}
            onBlur={() => {
              setActiveKey(null);
            }}
            onClick={() => {
              open(node);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') {
                return;
              }
              event.preventDefault();
              open(node);
            }}
          >
            <title>{title}</title>
            <rect
              className="connections-graph__mark"
              x={position.x - mark.width / 2}
              y={top}
              width={mark.width}
              height={mark.height}
              rx={2}
            />
            {labelled || isCenter || key === activeKey ? (
              <text
                className="connections-graph__label"
                x={labelX}
                y={top + mark.height + 13}
                textAnchor="middle"
              >
                {label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
