import { Icon, NoteTypeIcon } from '../ui/Icon.tsx';
import type { GraphNodeKind } from './graph-node-style.ts';

export function GraphNodeIcon({ kind }: { readonly kind: GraphNodeKind }) {
  if (kind === 'ghost') {
    return <Icon name="draft" className="graph-icon--ghost" />;
  }
  if (kind === 'tag') {
    return <Icon name="sell" className="graph-icon--tag" />;
  }
  return <NoteTypeIcon type={kind} />;
}
