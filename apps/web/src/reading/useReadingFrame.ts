import { useCallback, useEffect, type RefObject } from 'react';
import type { ReadingSettings } from './reading-settings.ts';
import { useReading } from './useReading.ts';

const READING_MESSAGE = 'gaveta:reading';
const ESCAPE_MESSAGE = 'gaveta:escape';

function postReadingToRenderIframe(
  iframeWindow: Window | null | undefined,
  { size, width, font }: ReadingSettings,
): void {
  try {
    iframeWindow?.postMessage({ type: READING_MESSAGE, size, width, font }, '*');
  } catch {
    // Cross-origin or detached frame.
  }
}

/**
 * Keeps the rendered note on the reading settings. The returned function posts them again and must
 * run on every frame load. Escape pressed inside the note arrives as a message, since keys do not
 * cross the frame.
 */
export function useReadingFrame(iframeRef: RefObject<HTMLIFrameElement | null>): () => void {
  const { active, settings, exit } = useReading();

  const post = useCallback(() => {
    postReadingToRenderIframe(iframeRef.current?.contentWindow, settings);
  }, [iframeRef, settings]);

  useEffect(post, [post]);

  useEffect(() => {
    if (!active) {
      return;
    }
    const onMessage = (event: MessageEvent<unknown>): void => {
      const frameWindow = iframeRef.current?.contentWindow ?? null;
      if (frameWindow === null || event.source !== frameWindow) {
        return;
      }
      const { data } = event;
      if (
        typeof data === 'object' &&
        data !== null &&
        (data as Record<string, unknown>).type === ESCAPE_MESSAGE
      ) {
        exit();
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, [active, exit, iframeRef]);

  return post;
}
