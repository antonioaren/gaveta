import { useEffect, useState } from 'react';

interface ElementSize {
  readonly width: number;
  readonly height: number;
}

const FALLBACK_SIZE: ElementSize = { width: 1200, height: 800 };

/** Content size of an element, null until the browser reports it. */
export function useElementSize(element: Element | null): ElementSize | null {
  const [size, setSize] = useState<ElementSize | null>(
    typeof ResizeObserver === 'undefined' ? FALLBACK_SIZE : null,
  );

  useEffect(() => {
    if (element === null || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) {
        return;
      }
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width > 0 && height > 0) {
        setSize({ width, height });
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [element]);

  return size;
}
