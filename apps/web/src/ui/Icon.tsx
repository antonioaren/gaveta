import type { NoteListItem } from '../api/types.ts';
import { MATERIAL_SYMBOLS, type IconName } from './material-symbols.ts';
import { noteTypeIconName } from './note-type-icon.ts';

/** Decorative icon. The control or text beside it carries the accessible name. */
export function Icon({
  name,
  size = 20,
  className = '',
}: {
  readonly name: IconName;
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={`ui-icon${className.length > 0 ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 -960 960 960"
      fill="currentColor"
    >
      <path d={MATERIAL_SYMBOLS[name]} />
    </svg>
  );
}

export function NoteTypeIcon({
  type,
  size = 20,
}: {
  readonly type: NoteListItem['type'];
  readonly size?: number;
}) {
  return (
    <Icon
      name={noteTypeIconName(type)}
      size={size}
      className={`note-type-icon note-type-icon--${type ?? 'unknown'}`}
    />
  );
}
