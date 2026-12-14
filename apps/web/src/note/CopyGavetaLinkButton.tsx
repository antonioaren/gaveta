import { Link2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { formatGavetaLinkForClipboard } from '../links/gaveta-note-link.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { Button } from '../ui/Button.tsx';

export function CopyGavetaLinkButton({
  noteId,
  noteRef,
  sectionId,
}: {
  readonly noteId: string | null;
  readonly noteRef: string;
  readonly sectionId: string | null;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<string | null>(null);

  const onCopy = useCallback(async () => {
    const value = formatGavetaLinkForClipboard(noteId, noteRef, sectionId);
    try {
      await navigator.clipboard.writeText(value);
      setStatus(t('web.note.copyGavetaLink.success'));
    } catch {
      setStatus(value);
    }
  }, [noteId, noteRef, sectionId, t]);

  return (
    <div className="note-toolbar__copy-link">
      <Button
        variant="ghost"
        size="sm"
        data-testid="copy-gaveta-link"
        aria-label={t('web.note.copyGavetaLink.aria')}
        onClick={() => {
          void onCopy();
        }}
      >
        <Link2 aria-hidden size={16} strokeWidth={2} />
        {t('web.note.copyGavetaLink')}
      </Button>
      {status !== null ? (
        <p className="note-toolbar__copy-status" role="status">
          {status}
        </p>
      ) : null}
    </div>
  );
}
