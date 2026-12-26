import { useEffect, useRef } from 'react';
import { pushLiveE2eLog } from '../live/live-e2e-log.ts';
import { appendRenderReloadQuery } from './render-frame.ts';
import { useRenderFrameUrl } from './useRenderFrameUrl.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { useTheme } from '../theme/useTheme.ts';
import { postThemeToRenderIframe } from '../theme/sync-render-theme.ts';
import { useReadingFrame } from '../reading/useReadingFrame.ts';
import { sendScrollSectionToRenderIframe } from './send-scroll-section.ts';

interface NoteRenderFrameProps {
  readonly noteId: string;
  readonly title: string;
  readonly reloadGeneration: number;
  readonly scrollSectionId: string | null;
  readonly onIframeWindow: (window: Window | null) => void;
  readonly onIframeLoad?: () => void;
}

function postScrollSection(iframeWindow: Window | null, sectionId: string | null): void {
  if (iframeWindow === null || sectionId === null) {
    return;
  }
  sendScrollSectionToRenderIframe(iframeWindow, sectionId);
}

export function NoteRenderFrame({
  noteId,
  title,
  reloadGeneration,
  scrollSectionId,
  onIframeWindow,
  onIframeLoad,
}: NoteRenderFrameProps) {
  const { t } = useI18n();
  const { resolved } = useTheme();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const renderSrc = useRenderFrameUrl(noteId);

  const postReading = useReadingFrame(iframeRef);

  const frameSrc =
    renderSrc === null
      ? null
      : reloadGeneration > 0
        ? appendRenderReloadQuery(renderSrc, reloadGeneration)
        : renderSrc;

  const frameKey = frameSrc === null ? noteId : `${noteId}:${String(reloadGeneration)}:${frameSrc}`;

  const syncWindow = (): void => {
    onIframeWindow(iframeRef.current?.contentWindow ?? null);
  };

  useEffect(() => {
    if (frameSrc === null) {
      return;
    }
    pushLiveE2eLog({
      kind: 'iframeNav',
      noteId,
      reloadGeneration,
      frameSrc,
    });
  }, [frameSrc, noteId, reloadGeneration]);

  useEffect(() => {
    postThemeToRenderIframe(iframeRef.current?.contentWindow ?? null, resolved);
  }, [resolved, frameSrc, reloadGeneration]);

  useEffect(() => {
    postScrollSection(iframeRef.current?.contentWindow ?? null, scrollSectionId);
  }, [scrollSectionId, frameSrc, reloadGeneration]);

  return renderSrc === null ? (
    <p className="note-pane__placeholder">{t('web.note.preparingView')}</p>
  ) : (
    <iframe
      key={frameKey}
      ref={iframeRef}
      className="note-pane__frame"
      title={t('web.note.renderFrameTitle', { title })}
      src={frameSrc ?? renderSrc}
      sandbox="allow-scripts"
      data-testid="note-render-frame"
      onLoad={() => {
        syncWindow();
        postThemeToRenderIframe(iframeRef.current?.contentWindow ?? null, resolved);
        postReading();
        postScrollSection(iframeRef.current?.contentWindow ?? null, scrollSectionId);
        onIframeLoad?.();
      }}
    />
  );
}
