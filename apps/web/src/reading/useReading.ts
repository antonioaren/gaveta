import { useContext } from 'react';
import { ReadingContext, type ReadingContextValue } from './reading-context.ts';

export function useReading(): ReadingContextValue {
  return useContext(ReadingContext);
}
