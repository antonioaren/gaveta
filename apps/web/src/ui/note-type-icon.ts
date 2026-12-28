import type { NoteListItem } from '../api/types.ts';
import type { IconName } from './material-symbols.ts';

/** Material icon for a note type; notes without a known type get a blank sheet. */
export function noteTypeIconName(type: NoteListItem['type']): IconName {
  switch (type) {
    case 'doc':
      return 'description';
    case 'slides':
      return 'slideshow';
    case 'todo':
      return 'checklist';
    case 'dashboard':
      return 'dashboard';
    case 'design':
      return 'palette';
    case 'artifact':
      return 'widgets';
    default:
      return 'draft';
  }
}
