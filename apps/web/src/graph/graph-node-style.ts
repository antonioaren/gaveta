import type { MessageKey } from '@gaveta/i18n';
import type { GraphNodeView } from '../api/types.ts';
import { isTagNodeKey } from './filter-graph.ts';

type NoteNodeKind = 'doc' | 'slides' | 'todo' | 'dashboard' | 'design' | 'artifact';
export type GraphNodeKind = NoteNodeKind | 'ghost' | 'tag';

export function graphNodeKind(node: GraphNodeView): GraphNodeKind {
  if (isTagNodeKey(node.id ?? '')) {
    return 'tag';
  }
  return node.ghost ? 'ghost' : (node.type ?? 'doc');
}

export const GRAPH_LEGEND_ENTRIES: readonly {
  readonly kind: GraphNodeKind;
  readonly labelKey: MessageKey;
}[] = [
  { kind: 'doc', labelKey: 'web.graph.legend.doc' },
  { kind: 'slides', labelKey: 'web.graph.legend.slides' },
  { kind: 'todo', labelKey: 'web.graph.legend.todo' },
  { kind: 'dashboard', labelKey: 'web.graph.legend.dashboard' },
  { kind: 'design', labelKey: 'web.graph.legend.design' },
  { kind: 'artifact', labelKey: 'web.graph.legend.artifact' },
  { kind: 'ghost', labelKey: 'web.graph.legend.ghost' },
  { kind: 'tag', labelKey: 'web.graph.legend.tag' },
];
