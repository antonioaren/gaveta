import { createContext } from 'react';
import { DEFAULT_READING_SETTINGS, type ReadingSettings } from './reading-settings.ts';

export interface ReadingContextValue {
  /** Reading mode: only the note and the reading bar are on screen. */
  readonly active: boolean;
  readonly settings: ReadingSettings;
  readonly enter: () => void;
  readonly exit: () => void;
  readonly update: (change: Partial<ReadingSettings>) => void;
}

const ignore = (): void => undefined;

/** The default serves a note frame shown outside the shell. */
export const ReadingContext = createContext<ReadingContextValue>({
  active: false,
  settings: DEFAULT_READING_SETTINGS,
  enter: ignore,
  exit: ignore,
  update: ignore,
});
