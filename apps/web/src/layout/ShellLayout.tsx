import { GlobalGraphView } from '../graph/GlobalGraphView.tsx';
import { AggregatedTasksView } from '../tasks/AggregatedTasksView.tsx';
import { ConnectionsPanel } from '../connections/ConnectionsPanel.tsx';
import { HealthPanel } from '../health/HealthPanel.tsx';
import { NoteExplorer } from '../explorer/NoteExplorer.tsx';
import { useVaultNotes } from '../hooks/useVaultNotes.ts';
import { NotePane } from '../note/NotePane.tsx';
import { TabBar } from '../tabs/TabBar.tsx';
import { SearchPaletteHost } from '../search/SearchPalette.tsx';
import { SearchPaletteProvider } from '../search/SearchPaletteProvider.tsx';
import { NewNoteDialog } from '../new-note/NewNoteDialog.tsx';
import { NewNoteDialogProvider } from '../new-note/NewNoteDialogProvider.tsx';
import { NewNoteShortcuts } from '../new-note/NewNoteShortcuts.tsx';
import { TabProvider } from '../tabs/TabContext.tsx';
import { NoteOpsHost } from '../note-ops/NoteOpsHost.tsx';
import { MigrationHost } from '../migration/MigrationHost.tsx';
import type { NoteListItem } from '../api/types.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { IconButton } from '../ui/IconButton.tsx';
import { ShellCabinet } from './ShellCabinet.tsx';
import { CABINET_ID, CABINET_OPENER_ID, useCabinetPanel } from './use-cabinet-panel.ts';
import { useShellView } from './use-shell-view.ts';
import { ReadingBar } from '../reading/ReadingBar.tsx';
import { ReadingProvider } from '../reading/ReadingProvider.tsx';
import { useReading } from '../reading/useReading.ts';
import { useMigrationActions } from '../migration/MigrationActionsContext.tsx';

export function ShellLayout() {
  const vault = useVaultNotes();
  return (
    <TabProvider>
      <MigrationHost onVaultChanged={vault.reload}>
        <ReadingProvider>
          <ShellLayoutBody
            notes={vault.notes}
            loading={vault.loading}
            error={vault.error}
            liveError={vault.liveError}
            reload={vault.reload}
          />
        </ReadingProvider>
      </MigrationHost>
    </TabProvider>
  );
}

function ShellLayoutBody({
  notes,
  loading,
  error,
  liveError,
  reload,
}: {
  readonly notes: readonly NoteListItem[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly liveError: string | null;
  readonly reload: () => void;
}) {
  const migration = useMigrationActions();
  const { t } = useI18n();
  const view = useShellView();
  const panel = useCabinetPanel();
  const reading = useReading();

  return (
    <NewNoteDialogProvider>
      <NewNoteShortcuts />
      <NewNoteDialog notes={notes} />
      <NoteOpsHost notes={notes} onRefreshNotes={reload}>
        {(openNoteOp) => (
          <SearchPaletteProvider>
            <SearchPaletteHost />
            <div className={reading.active ? 'shell shell--reading' : 'shell'}>
              <ReadingBar notes={notes} />
              <ShellCabinet panel={panel}>
                <NoteExplorer
                  notes={notes}
                  loading={loading}
                  error={liveError ?? error}
                  onNoteOp={openNoteOp}
                  onExportFolder={(folderPath, label) => {
                    migration.openExport({ kind: 'folder', ref: folderPath, label });
                  }}
                  onExportNote={(ref, label) => {
                    migration.openExport({ kind: 'note', ref, label });
                  }}
                />
              </ShellCabinet>
              <div className="shell__center" inert={panel.open}>
                <div className="shell__bar">
                  <IconButton
                    id={CABINET_OPENER_ID}
                    icon="left_panel_open"
                    label={t('web.cabinet.open')}
                    className="cabinet-opener"
                    aria-expanded={panel.open}
                    aria-controls={CABINET_ID}
                    onClick={panel.show}
                  />
                  <TabBar />
                </div>
                <main className={`shell__main shell__main--${view}`}>
                  {view === 'graph' ? (
                    <GlobalGraphView />
                  ) : view === 'tasks' ? (
                    <AggregatedTasksView />
                  ) : (
                    <NotePane
                      onNoteOp={openNoteOp}
                      notes={notes}
                      onExportNote={(ref, label) => {
                        migration.openExport({ kind: 'note', ref, label });
                      }}
                    />
                  )}
                </main>
              </div>
              {view === 'notes' ? (
                <div className="shell__rail" inert={panel.open}>
                  <ConnectionsPanel />
                  <HealthPanel />
                </div>
              ) : null}
            </div>
          </SearchPaletteProvider>
        )}
      </NoteOpsHost>
    </NewNoteDialogProvider>
  );
}
