import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/useI18n.ts';
import { Icon } from '../ui/Icon.tsx';
import { useReading } from './useReading.ts';

/** Enters reading mode. It stays mounted, hidden by CSS, so focus can come back to it. */
export function ReadButton() {
  const { t } = useI18n();
  const { active, enter } = useReading();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasActive = useRef(active);

  useEffect(() => {
    if (wasActive.current && !active) {
      buttonRef.current?.focus();
    }
    wasActive.current = active;
  }, [active]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="ui-btn ui-btn--outline ui-btn--md note-read-button"
      data-testid="note-read-button"
      onClick={enter}
    >
      <Icon name="menu_book" size={18} />
      {t('web.reading.read')}
    </button>
  );
}
