import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GraphEdgeView, GraphNodeView } from '../api/types.ts';
import { graphNodeKey } from '../connections/graph-ref.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { IconButton } from '../ui/IconButton.tsx';
import { buildAdjacency, neighborKeys } from './adjacency.ts';
import { revealBox, WHOLE_BOARD, zoomAt, type BoardView } from './board-view.ts';
import {
  boardSize,
  CARD_NODE_LIMIT,
  COMPACT_NODE_LIMIT,
  graphCard,
  MARKER_SIZE,
  type GraphCard,
  type MeasureText,
} from './graph-cards.ts';
import { GRAPH_LEGEND_ENTRIES, graphNodeKind, type GraphNodeKind } from './graph-node-style.ts';
import { GraphNodeIcon } from './GraphNodeIcon.tsx';
import { useElementSize } from './useElementSize.ts';
import { useForceLayout, type BoardLayout } from './useForceLayout.ts';
import { useTextMeasure } from './useTextMeasure.ts';

const CARD_GAP = 14;
const MARKER_GAP = 8;
const HALO = 4;
const ZOOM_STEP = 1.25;

interface BoardNode {
  readonly key: string;
  readonly node: GraphNodeView;
  readonly title: string;
  readonly kind: GraphNodeKind;
  readonly links: number;
  readonly card: GraphCard;
}

interface GraphBoardProps {
  readonly nodes: readonly GraphNodeView[];
  readonly edges: readonly GraphEdgeView[];
  readonly selectedKey: string | null;
  readonly onOpen: (node: GraphNodeView) => void;
  /** Extra content over the canvas, such as the sheet for a ghost note. */
  readonly children?: ReactNode;
}

function describeNodes(
  nodes: readonly GraphNodeView[],
  adjacency: Map<string, Set<string>>,
  measure: MeasureText | null,
): readonly BoardNode[] {
  if (measure === null) {
    return [];
  }
  const compact = nodes.length > COMPACT_NODE_LIMIT;
  return nodes.map((node) => {
    const key = graphNodeKey(node);
    const title = node.title.length > 0 ? node.title : key;
    const neighbors = adjacency.get(key);
    const links = (neighbors?.size ?? 0) - (neighbors?.has(key) === true ? 1 : 0);
    const card = graphCard(title, links, measure, compact);
    return { key, node, title, kind: graphNodeKind(node), links, card };
  });
}

/** Pixels on screen to board units, before pan and zoom. */
function boardScale(svg: SVGSVGElement, layout: BoardLayout): number {
  const box = svg.getBoundingClientRect();
  const pixels = Math.min(box.width / layout.width, box.height / layout.height);
  return pixels > 0 ? 1 / pixels : 1;
}

function boardPoint(
  svg: SVGSVGElement,
  layout: BoardLayout,
  client: { readonly clientX: number; readonly clientY: number },
): { readonly x: number; readonly y: number } {
  const box = svg.getBoundingClientRect();
  const scale = boardScale(svg, layout);
  return {
    x: layout.width / 2 + (client.clientX - box.left - box.width / 2) * scale,
    y: layout.height / 2 + (client.clientY - box.top - box.height / 2) * scale,
  };
}

export function GraphBoard({ nodes, edges, selectedKey, onOpen, children }: GraphBoardProps) {
  const { t } = useI18n();
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; view: BoardView; scale: number } | null>(null);
  const [view, setView] = useState<BoardView>(WHOLE_BOARD);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const canvasSize = useElementSize(canvas);
  const measure = useTextMeasure();

  const asCards = nodes.length <= CARD_NODE_LIMIT;
  const gap = asCards ? CARD_GAP : MARKER_GAP;
  const adjacency = useMemo(() => buildAdjacency(edges), [edges]);
  const boardNodes = useMemo(
    () => describeNodes(nodes, adjacency, measure),
    [nodes, adjacency, measure],
  );
  const boxes = useMemo(
    () =>
      boardNodes.map(({ key, card }) => {
        const { width, height } = asCards ? card : MARKER_SIZE;
        return { key, width, height };
      }),
    [boardNodes, asCards],
  );
  const board = useMemo(
    () => (canvasSize === null ? null : boardSize(boxes, canvasSize, gap)),
    [boxes, canvasSize, gap],
  );
  const { layout, computing } = useForceLayout(boxes, edges, board, gap);

  const known = (key: string | null): string | null =>
    key !== null && boxes.some((box) => box.key === key) ? key : null;
  const activeKey = known(hoveredKey) ?? known(focusedKey) ?? known(selectedKey);
  const highlight = useMemo(
    () => (activeKey === null ? null : new Set([activeKey, ...neighborKeys(adjacency, activeKey)])),
    [adjacency, activeKey],
  );
  const activeNode = boardNodes.find((item) => item.key === activeKey);

  useEffect(() => {
    if (canvas === null || layout === null) {
      return;
    }
    // React wheel handlers are passive, so they cannot stop the page from scrolling.
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      if (svgRef.current === null) {
        return;
      }
      const point = boardPoint(svgRef.current, layout, event);
      const factor = event.deltaY > 0 ? 0.9 : 1.1;
      setView((current) => zoomAt(current, factor, point));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [canvas, layout]);

  const isActiveEdge = (edge: GraphEdgeView): boolean =>
    activeKey !== null && (edge.from === activeKey || edge.to === activeKey);
  const paintedEdges =
    activeKey === null
      ? edges
      : [...edges].sort((a, b) => Number(isActiveEdge(a)) - Number(isActiveEdge(b)));

  const selected = selectedKey === null ? undefined : layout?.positions.get(selectedKey);
  const sheetOnRight =
    selected !== undefined && layout !== null && selected.x * view.zoom + view.x < layout.width / 2;
  const center = { x: (layout?.width ?? 0) / 2, y: (layout?.height ?? 0) / 2 };

  return (
    <div className="graph-view__body" aria-busy={computing}>
      <div
        ref={setCanvas}
        className="graph-view__canvas"
        onPointerDown={(event) => {
          if (event.button !== 0 || svgRef.current === null || layout === null) {
            return;
          }
          dragRef.current = {
            x: event.clientX,
            y: event.clientY,
            view,
            scale: boardScale(svgRef.current, layout),
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (drag === null) {
            return;
          }
          const x = drag.view.x + (event.clientX - drag.x) * drag.scale;
          const y = drag.view.y + (event.clientY - drag.y) * drag.scale;
          setView((current) => ({ ...current, x, y }));
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        {layout === null || boardNodes.length === 0 ? (
          nodes.length > 0 ? (
            <p className="graph-view__status graph-view__status--board" role="status">
              {t('web.graph.preparing')}
            </p>
          ) : null
        ) : (
          <svg
            ref={svgRef}
            className={`graph-view__svg${asCards ? '' : ' graph-view__svg--markers'}`}
            viewBox={`0 0 ${String(layout.width)} ${String(layout.height)}`}
            role="group"
            aria-label={t('web.graph.aria')}
          >
            <g
              transform={`translate(${String(view.x)} ${String(view.y)}) scale(${String(view.zoom)})`}
            >
              {paintedEdges.map((edge, index) => {
                const from = layout.positions.get(edge.from);
                const to = layout.positions.get(edge.to);
                if (from === undefined || to === undefined) {
                  return null;
                }
                const state = isActiveEdge(edge)
                  ? ' graph-view__edge--active'
                  : activeKey !== null
                    ? ' graph-view__edge--dim'
                    : '';
                return (
                  <line
                    key={`${edge.from}-${edge.to}-${String(index)}`}
                    className={`graph-view__edge${state}`}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                  />
                );
              })}
              {boardNodes.map((item) => {
                const position = layout.positions.get(item.key);
                if (position === undefined) {
                  return null;
                }
                const state =
                  item.key === activeKey
                    ? ' graph-view__node--active'
                    : highlight === null
                      ? ''
                      : highlight.has(item.key)
                        ? ' graph-view__node--near'
                        : ' graph-view__node--dim';
                return (
                  <g
                    key={item.key}
                    className={`graph-view__node graph-view__node--${item.kind}${state}`}
                    transform={`translate(${String(position.x)} ${String(position.y)})`}
                    tabIndex={0}
                    role="button"
                    aria-label={item.title}
                    aria-description={t('web.graph.nodeLinks', { count: item.links })}
                    onMouseEnter={() => {
                      setHoveredKey(item.key);
                    }}
                    onMouseLeave={() => {
                      setHoveredKey((current) => (current === item.key ? null : current));
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                    }}
                    onFocus={(event) => {
                      setFocusedKey(item.key);
                      // A click also focuses: moving the card then would make the click miss it.
                      if (event.currentTarget.matches(':focus-visible')) {
                        const { width, height } = item.card;
                        setView((current) =>
                          revealBox(current, { ...position, width, height }, layout),
                        );
                      }
                    }}
                    onBlur={() => {
                      setFocusedKey((current) => (current === item.key ? null : current));
                    }}
                    onClick={() => {
                      onOpen(item.node);
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') {
                        return;
                      }
                      event.preventDefault();
                      onOpen(item.node);
                    }}
                  >
                    {asCards ? <CardFace item={item} /> : <Marker />}
                  </g>
                );
              })}
              {!asCards && activeNode !== undefined ? (
                <MarkerCard item={activeNode} layout={layout} />
              ) : null}
            </g>
          </svg>
        )}
        <div className={`graph-view__sheet${sheetOnRight ? ' graph-view__sheet--right' : ''}`}>
          {children}
        </div>
      </div>
      <aside className="graph-view__aside" aria-label={t('web.graph.aside.aria')}>
        <h2 className="visually-hidden">{t('web.graph.legend')}</h2>
        <ul className="graph-view__legend">
          {GRAPH_LEGEND_ENTRIES.map((item) => (
            <li key={item.kind}>
              <GraphNodeIcon kind={item.kind} />
              {t(item.labelKey)}
            </li>
          ))}
        </ul>
        <div className="graph-view__zoom">
          <IconButton
            icon="remove"
            label={t('web.graph.zoomOut')}
            onClick={() => {
              setView((current) => zoomAt(current, 1 / ZOOM_STEP, center));
            }}
          />
          <IconButton
            icon="add"
            label={t('web.graph.zoomIn')}
            onClick={() => {
              setView((current) => zoomAt(current, ZOOM_STEP, center));
            }}
          />
          <IconButton
            icon="fit_screen"
            label={t('web.graph.fitView')}
            onClick={() => {
              setView(WHOLE_BOARD);
            }}
          />
        </div>
      </aside>
    </div>
  );
}

function CardFace({ item }: { readonly item: BoardNode }) {
  const { card, kind, title, links } = item;
  const left = -card.width / 2;
  return (
    <>
      <rect
        className="graph-view__halo"
        x={left - HALO}
        y={-card.height / 2 - HALO}
        width={card.width + HALO * 2}
        height={card.height + HALO * 2}
        rx={8}
      />
      <rect
        className="graph-view__card"
        x={left}
        y={-card.height / 2}
        width={card.width}
        height={card.height}
        rx={kind === 'tag' ? card.height / 2 : 4}
      />
      <g transform={`translate(${String(left + card.iconX)} -10)`}>
        <GraphNodeIcon kind={kind} />
      </g>
      <text className="graph-view__label" x={left + card.labelX} dominantBaseline="central">
        {card.label}
      </text>
      <text className="graph-view__count" x={left + card.countX} dominantBaseline="central">
        {links}
      </text>
      {card.label === title ? null : <title>{title}</title>}
    </>
  );
}

function Marker() {
  const { width, height } = MARKER_SIZE;
  return (
    <rect
      className="graph-view__card graph-view__card--marker"
      x={-width / 2}
      y={-height / 2}
      width={width}
      height={height}
      rx={2}
    />
  );
}

/** Label of the active marker, painted over the other markers and kept on the board. */
function MarkerCard({ item, layout }: { readonly item: BoardNode; readonly layout: BoardLayout }) {
  const position = layout.positions.get(item.key);
  if (position === undefined) {
    return null;
  }
  const half = item.card.width / 2 + HALO;
  const x = Math.max(half, Math.min(layout.width - half, position.x));
  const offset = item.card.height / 2 + MARKER_SIZE.height;
  const y = position.y + (position.y > offset * 2 ? -offset : offset);
  return (
    <g
      className={`graph-view__marker-card graph-view__node--${item.kind} graph-view__node--active`}
      transform={`translate(${String(x)} ${String(y)})`}
      aria-hidden="true"
    >
      <CardFace item={item} />
    </g>
  );
}
