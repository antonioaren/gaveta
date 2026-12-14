import type { MessageKey } from '@gaveta/i18n';
import type { NoteLifecycleStatus } from '../api/types.ts';

const NOTE_STATUS_KEYS: Record<NoteLifecycleStatus, MessageKey> = {
  none: 'web.noteStatus.none',
  active: 'web.noteStatus.active',
  'on-hold': 'web.noteStatus.onHold',
  completed: 'web.noteStatus.completed',
  dropped: 'web.noteStatus.dropped',
};

export function noteStatusMessageKey(status: NoteLifecycleStatus): MessageKey {
  return NOTE_STATUS_KEYS[status];
}
