import { Icon } from '../ui/Icon.tsx';
import type { IconName } from '../ui/material-symbols.ts';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import type { NoteListItem, SearchHitView } from '../api/types.ts';
import { useVaultNotes } from '../hooks/useVaultNotes.ts';
import { useTabs } from '../tabs/useTabs.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { noteTypeMessageKeyForFilter } from '../i18n/note-type-label.ts';
import {
  codeEditorPaletteCommands,
  runCodeEditorPaletteCommand,
} from '../editor/code/code-editor-palette-commands.ts';
import { useCodeEditorPaletteActive } from '../editor/code/use-code-editor-palette-active.ts';
import {
  filterPaletteCommands,
  navigationCommands,
  type PaletteCommand,
} from './palette-commands.ts';
import { resolveSearchHitOpen } from './resolve-search-hit.ts';
import { SnippetText } from './SnippetText.tsx';
import { usePaletteSearch } from './usePaletteSearch.ts';
import { useSearchPalette } from '../search/useSearchPalette.ts';

type PaletteItem =
  | { readonly kind: 'command'; readonly command: PaletteCommand }
  | { readonly kind: 'hit'; readonly hit: SearchHitView };

interface SearchPaletteProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly notes: readonly NoteListItem[];
}

export function SearchPalette({ open, onClose, notes }: SearchPaletteProps) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [openError, setOpenError] = useState<string | null>(null);
  const navigate = useNavigate();
  const tabState = useTabs();
  const { t } = useI18n();
  const { hits, loading, error } = usePaletteSearch(query, open);
  const codeEditorActive = useCodeEditorPaletteActive();

  const commands = useMemo(() => {
    const base = navigationCommands(t);
    const editor = codeEditorActive ? codeEditorPaletteCommands(t) : [];
    return filterPaletteCommands([...editor, ...base], query);
  }, [codeEditorActive, query, t]);
  const items = useMemo((): readonly PaletteItem[] => {
    const commandItems = commands.map((command) => ({ kind: 'command' as const, command }));
    const hitItems = hits.map((hit) => ({ kind: 'hit' as const, hit }));
    return [...commandItems, ...hitItems];
  }, [commands, hits]);

  const selectedIndex = Math.min(activeIndex, Math.max(items.length - 1, 0));

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  const closePalette = useCallback(() => {
    setQuery('');
    setActiveIndex(0);
    setOpenError(null);
    onClose();
  }, [onClose]);

  const openSearchHit = useCallback(
    async (hit: SearchHitView) => {
      const resolved = await resolveSearchHitOpen(hit, notes);
      if (!resolved.ok) {
        setOpenError(resolved.message);
        return;
      }
      tabState.openTab(resolved.ref, hit.title, hit.path, resolved.noteId);
      closePalette();
    },
    [closePalette, notes, tabState],
  );

  const activate = useCallback(
    (item: PaletteItem) => {
      if (item.kind === 'command') {
        if (item.command.id.startsWith('code-')) {
          void runCodeEditorPaletteCommand(item.command.id);
          closePalette();
          return;
        }
        if (item.command.id === 'nav-back') {
          void navigate(-1);
        } else if (item.command.id === 'nav-forward') {
          void navigate(1);
        }
        closePalette();
        return;
      }
      void openSearchHit(item.hit);
    },
    [closePalette, navigate, openSearchHit],
  );

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, Math.max(items.length - 1, 0)));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[selectedIndex];
      if (item !== undefined) {
        activate(item);
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closePalette();
    }
  };

  const onDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePalette();
      return;
    }
    if (event.key !== 'Tab' || dialogRef.current === null) {
      return;
    }
    const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) {
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (first === undefined || last === undefined) {
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open) {
    return null;
  }

  const activeOptionId =
    items.length > 0 ? `${listboxId}-option-${String(selectedIndex)}` : undefined;

  const commandIcon = (commandId: string): IconName => {
    if (commandId === 'nav-back') {
      return 'arrow_back';
    }
    if (commandId === 'nav-forward') {
      return 'arrow_forward';
    }
    return 'search';
  };

  return (
    <div
      className="palette-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          closePalette();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label={t('web.palette.aria')}
        onKeyDown={onDialogKeyDown}
      >
        <label className="palette__label" htmlFor={`${listboxId}-input`}>
          {t('web.palette.label')}
        </label>
        <input
          ref={inputRef}
          id={`${listboxId}-input`}
          className="palette__input"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={items.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          placeholder={t('web.palette.placeholder')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpenError(null);
          }}
          onKeyDown={onInputKeyDown}
        />
        <ul
          id={listboxId}
          className="palette__list"
          role="listbox"
          aria-label={t('web.palette.list.aria')}
        >
          {items.length === 0 && !loading && error === null ? (
            <li className="palette__empty" role="presentation">
              {query.trim().length === 0
                ? t('web.palette.empty.noQuery')
                : t('web.palette.empty.noResults')}
            </li>
          ) : null}
          {error !== null ? (
            <li className="palette__error" role="alert">
              {error}
            </li>
          ) : null}
          {openError !== null ? (
            <li className="palette__error" role="alert">
              {openError}
            </li>
          ) : null}
          {loading ? (
            <li className="palette__status" role="status">
              {t('web.palette.searching')}
            </li>
          ) : null}
          {items.map((item, index) => {
            const optionId = `${listboxId}-option-${String(index)}`;
            const selected = index === selectedIndex;
            if (item.kind === 'command') {
              return (
                <li
                  key={item.command.id}
                  id={optionId}
                  role="option"
                  aria-selected={selected}
                  className={`palette__option${selected ? ' palette__option--active' : ''}`}
                  onMouseEnter={() => {
                    setActiveIndex(index);
                  }}
                  onMouseDown={(event) => {
                    event.preventDefault();
                  }}
                  onClick={() => {
                    activate(item);
                  }}
                >
                  <div className="palette__option-layout">
                    <Icon
                      name={commandIcon(item.command.id)}
                      className="palette__option-icon"
                      size={18}
                    />
                    <div>
                      <span className="palette__option-title">{item.command.label}</span>
                      <span className="palette__option-meta">{t('web.palette.command.meta')}</span>
                    </div>
                  </div>
                </li>
              );
            }
            const hit = item.hit;
            const typeClass = hit.type ?? 'unknown';
            return (
              <li
                key={`${hit.path}-${String(index)}`}
                id={optionId}
                role="option"
                aria-selected={selected}
                className={`palette__option palette__option--note${selected ? ' palette__option--active' : ''}`}
                onMouseEnter={() => {
                  setActiveIndex(index);
                }}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  activate(item);
                }}
              >
                <div className="palette__option-layout">
                  <Icon name="description" className="palette__option-icon" size={18} />
                  <div>
                    <div className="palette__option-row">
                      <span className="palette__option-title">{hit.title}</span>
                      {hit.type !== null ? (
                        <span className={`badge badge--${typeClass}`}>
                          {(() => {
                            const typeKey = noteTypeMessageKeyForFilter(hit.type);
                            return typeKey !== null ? t(typeKey) : hit.type;
                          })()}
                        </span>
                      ) : null}
                    </div>
                    <SnippetText snippet={hit.snippet} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <footer className="palette__footer">{t('web.palette.footer.hint')}</footer>
      </div>
    </div>
  );
}

export function SearchPaletteHost() {
  const { notes } = useVaultNotes();
  const { open, setOpen } = useSearchPalette();

  return (
    <SearchPalette
      open={open}
      notes={notes}
      onClose={() => {
        setOpen(false);
      }}
    />
  );
}
