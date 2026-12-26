import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ReadingContext, type ReadingContextValue } from './reading-context.ts';
import {
  readReadingSettings,
  writeReadingSettings,
  type ReadingSettings,
} from './reading-settings.ts';

const VIEWS_WITHOUT_NOTE = ['/grafo', '/tareas'];

export function ReadingProvider({ children }: { readonly children: ReactNode }) {
  const { pathname } = useLocation();
  const [active, setActive] = useState(false);
  const [settings, setSettings] = useState<ReadingSettings>(() => readReadingSettings());

  if (active && VIEWS_WITHOUT_NOTE.includes(pathname)) {
    setActive(false);
  }

  // The visual editor lives in this document, so its styles read the same attributes as notes.
  useEffect(() => {
    const { dataset } = document.documentElement;
    dataset.readingSize = settings.size;
    dataset.readingWidth = settings.width;
    dataset.readingFont = settings.font;
  }, [settings]);

  const enter = useCallback(() => {
    setActive(true);
  }, []);
  const exit = useCallback(() => {
    setActive(false);
  }, []);
  const update = useCallback(
    (change: Partial<ReadingSettings>) => {
      const next = { ...settings, ...change };
      writeReadingSettings(next);
      setSettings(next);
    },
    [settings],
  );

  const value = useMemo(
    (): ReadingContextValue => ({ active, settings, enter, exit, update }),
    [active, settings, enter, exit, update],
  );

  return <ReadingContext.Provider value={value}>{children}</ReadingContext.Provider>;
}
