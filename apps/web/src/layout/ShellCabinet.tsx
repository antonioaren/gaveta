import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Locale } from '@gaveta/i18n';
import { useMigrationActions } from '../migration/MigrationActionsContext.tsx';
import { useI18n } from '../i18n/useI18n.ts';
import { useSearchPalette } from '../search/useSearchPalette.ts';
import { useTheme } from '../theme/useTheme.ts';
import type { ThemePreference } from '../theme/theme-preference.ts';
import { Icon } from '../ui/Icon.tsx';
import { IconButton } from '../ui/IconButton.tsx';
import { GavetaMark } from '../ui/GavetaMark.tsx';
import { DropdownMenu, DropdownMenuItem } from '../ui/DropdownMenu.tsx';
import { CABINET_CLOSE_ID, CABINET_ID, type CabinetPanel } from './use-cabinet-panel.ts';
import { useShellView } from './use-shell-view.ts';

const THEME_OPTIONS: readonly ThemePreference[] = ['system', 'light', 'dark'];

const VIEWS = [
  { view: 'notes', path: '/', label: 'web.topbar.notes', testId: 'topbar-notes' },
  { view: 'graph', path: '/grafo', label: 'web.topbar.graph', testId: 'topbar-graph' },
  { view: 'tasks', path: '/tareas', label: 'web.topbar.tasks', testId: 'topbar-tasks' },
] as const;

export function ShellCabinet({
  panel,
  children,
}: {
  readonly panel: CabinetPanel;
  readonly children: ReactNode;
}) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { setOpen: setPaletteOpen } = useSearchPalette();
  const currentView = useShellView();

  return (
    <>
      {panel.open ? <div className="cabinet-backdrop" onClick={panel.close} /> : null}
      <div
        id={CABINET_ID}
        className={`cabinet${panel.open ? ' cabinet--open' : ''}`}
        role={panel.open ? 'dialog' : undefined}
        aria-modal={panel.open ? true : undefined}
        aria-label={panel.open ? t('web.cabinet.aria') : undefined}
        onKeyDown={panel.onKeyDown}
      >
        <header className="cabinet__header">
          <GavetaMark width={34} />
          <span className="cabinet__brand">{t('web.shell.brand')}</span>
          <IconButton
            icon="arrow_back"
            label={t('web.topbar.back')}
            onClick={() => {
              void navigate(-1);
            }}
          />
          <IconButton
            icon="arrow_forward"
            label={t('web.topbar.forward')}
            onClick={() => {
              void navigate(1);
            }}
          />
          <SettingsMenu />
          <IconButton
            id={CABINET_CLOSE_ID}
            icon="close"
            label={t('web.cabinet.close')}
            className="cabinet__close"
            onClick={panel.close}
          />
        </header>
        <nav className="cabinet__views" aria-label={t('web.topbar.mainNav.aria')}>
          {VIEWS.map(({ view, path, label, testId }) => (
            <button
              key={view}
              type="button"
              className="cabinet__view"
              aria-current={view === currentView ? 'page' : undefined}
              data-testid={testId}
              onClick={() => {
                panel.close();
                if (view !== currentView) {
                  void navigate(path);
                }
              }}
            >
              {t(label)}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="cabinet__search"
          data-testid="search-palette-trigger"
          onClick={() => {
            panel.close();
            setPaletteOpen(true);
          }}
        >
          <Icon name="search" size={20} />
          <span className="cabinet__search-label">{t('web.searchTrigger.label')}</span>
          <kbd className="cabinet__search-keys">{t('web.searchTrigger.shortcut')}</kbd>
        </button>
        {children}
      </div>
    </>
  );
}

function SettingsMenu() {
  const migration = useMigrationActions();
  const { t, locale, setLocale } = useI18n();
  const { preference, setPreference } = useTheme();
  return (
    <DropdownMenu
      testId="shell-settings-menu"
      trigger={({ open, toggle, menuId }) => (
        <IconButton
          icon="more_horiz"
          label={t('web.topbar.more.aria')}
          aria-expanded={open}
          aria-controls={menuId}
          data-testid="shell-settings-trigger"
          onClick={toggle}
        />
      )}
    >
      <DropdownMenuItem
        testId="vault-import"
        onSelect={() => {
          migration.openImportPicker();
        }}
      >
        <Icon name="upload" size={16} />
        {t('web.common.import')}
      </DropdownMenuItem>
      <DropdownMenuItem
        testId="vault-export"
        onSelect={() => {
          migration.openExport({ kind: 'vault' });
        }}
      >
        <Icon name="download" size={16} />
        {t('web.common.exportMarkdown')}
      </DropdownMenuItem>
      <div className="ui-menu__subhead" role="presentation">
        {t('web.language.select.aria')}
      </div>
      <label className="ui-menu__select-row">
        <Icon name="language" size={16} />
        <select
          className="ui-menu__select"
          data-testid="language-select"
          aria-label={t('web.language.select.aria')}
          value={locale}
          onChange={(event) => {
            setLocale(event.target.value as Locale);
          }}
        >
          <option value="en">{t('web.language.en')}</option>
          <option value="es">{t('web.language.es')}</option>
        </select>
        <Icon name="keyboard_arrow_down" size={14} className="ui-menu__select-chevron" />
      </label>
      <div className="ui-menu__subhead" role="presentation">
        {t('web.theme.select.aria')}
      </div>
      {THEME_OPTIONS.map((option) => (
        <DropdownMenuItem
          key={option}
          onSelect={() => {
            setPreference(option);
          }}
        >
          {option === 'light' ? (
            <Icon name="light_mode" size={16} />
          ) : option === 'dark' ? (
            <Icon name="dark_mode" size={16} />
          ) : (
            <Icon name="contrast" size={16} />
          )}
          {t(`web.theme.${option}`)}
          {preference === option ? (
            <Icon name="check" size={16} className="ui-menu__check" />
          ) : null}
        </DropdownMenuItem>
      ))}
      <select
        className="visually-hidden"
        data-testid="theme-select"
        aria-hidden
        tabIndex={-1}
        value={preference}
        disabled
      >
        {THEME_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </DropdownMenu>
  );
}
