import { useEffect, useId, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { NoteListItem } from '../api/types.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { useTheme } from '../theme/useTheme.ts';
import { Icon } from '../ui/Icon.tsx';
import type { IconName } from '../ui/material-symbols.ts';
import { READING_FONTS, READING_SIZES, READING_WIDTHS } from './reading-settings.ts';
import { useReading } from './useReading.ts';

interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: IconName;
}

function ChoiceGroup<T extends string>({
  label,
  choices,
  current,
  onPick,
}: {
  readonly label: string;
  readonly choices: readonly Choice<T>[];
  readonly current: T;
  readonly onPick: (value: T) => void;
}) {
  return (
    <div className="reading-bar__group" role="group" aria-label={label}>
      <span className="reading-bar__label" aria-hidden="true">
        {label}
      </span>
      {choices.map((choice) => (
        <button
          key={choice.value}
          type="button"
          className="reading-bar__choice"
          aria-pressed={choice.value === current}
          onClick={() => {
            onPick(choice.value);
          }}
        >
          {choice.icon !== undefined ? <Icon name={choice.icon} /> : null}
          {choice.label}
        </button>
      ))}
    </div>
  );
}

/** Closes reading mode on Escape, unless a dialog or a field being edited needs the key. */
function useEscape(active: boolean, exit: () => void): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.isComposing) {
        return;
      }
      const editing =
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable="true"]') !== null;
      if (!editing && document.querySelector('[role="dialog"]') === null) {
        exit();
      }
    };
    // Captured, so an open dialog is still there to be seen before its own handler closes it.
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [active, exit]);
}

export function ReadingBar({ notes }: { readonly notes: readonly NoteListItem[] }) {
  const { active, exit } = useReading();
  useEscape(active, exit);
  return active ? <ReadingBarContent notes={notes} /> : null;
}

function ReadingBarContent({ notes }: { readonly notes: readonly NoteListItem[] }) {
  const { t } = useI18n();
  const { settings, update, exit } = useReading();
  const { resolved, setPreference } = useTheme();
  const { ref } = useParams();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId();
  const openRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    openRef.current?.focus();
  }, []);

  // Boards and decks set their own width, and boards their own text, so those controls would do
  // nothing there.
  const type = notes.find((note) => note.id === ref || note.path === ref)?.type ?? 'doc';
  const fixedText = type === 'dashboard' || type === 'design';
  const fixedWidth = type !== 'doc' && type !== 'todo';

  return (
    <div
      className="reading-bar"
      role="region"
      aria-label={t('web.reading.aria')}
      data-testid="reading-bar"
    >
      <button
        ref={openRef}
        type="button"
        className="reading-bar__open"
        data-testid="reading-open-cabinet"
        onClick={exit}
      >
        <Icon name="left_panel_open" size={24} />
        {t('web.reading.openCabinet')}
      </button>
      <button
        type="button"
        className="reading-bar__toggle"
        data-testid="reading-options-toggle"
        aria-expanded={optionsOpen}
        aria-controls={optionsId}
        onClick={() => {
          setOptionsOpen((open) => !open);
        }}
      >
        <Icon name="tune" />
        {t('web.reading.options')}
      </button>
      <div
        id={optionsId}
        className={`reading-bar__options${optionsOpen ? ' reading-bar__options--open' : ''}`}
      >
        {fixedText ? null : (
          <ChoiceGroup
            label={t('web.reading.size')}
            choices={READING_SIZES.map((value) => ({
              value,
              label: t(`web.reading.size.${value}`),
            }))}
            current={settings.size}
            onPick={(size) => {
              update({ size });
            }}
          />
        )}
        {fixedWidth ? null : (
          <ChoiceGroup
            label={t('web.reading.width')}
            choices={READING_WIDTHS.map((value) => ({
              value,
              label: t(`web.reading.width.${value}`),
            }))}
            current={settings.width}
            onPick={(width) => {
              update({ width });
            }}
          />
        )}
        {fixedText ? null : (
          <ChoiceGroup
            label={t('web.reading.font')}
            choices={READING_FONTS.map((value) => ({
              value,
              label: t(`web.reading.font.${value}`),
            }))}
            current={settings.font}
            onPick={(font) => {
              update({ font });
            }}
          />
        )}
        <ChoiceGroup
          label={t('web.reading.paper')}
          choices={[
            { value: 'light', label: t('web.theme.light'), icon: 'light_mode' },
            { value: 'dark', label: t('web.theme.dark'), icon: 'dark_mode' },
          ]}
          current={resolved}
          onPick={setPreference}
        />
      </div>
    </div>
  );
}
