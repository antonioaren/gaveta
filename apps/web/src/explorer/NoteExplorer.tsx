import { Icon, NoteTypeIcon } from '../ui/Icon.tsx';
import { useId, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from '../ui/IconButton.tsx';
import { FolderOpsDialog } from '../folder-ops/FolderOpsDialog.tsx';
import type { FolderOpKind } from '../folder-ops/folder-op-kind.ts';
import { ExplorerNoteContextMenu } from './ExplorerNoteContextMenu.tsx';
import { ExplorerFolderContextMenu } from './ExplorerFolderContextMenu.tsx';
import type { NoteListItem } from '../api/types.ts';
import {
  buildFolderTree,
  collectStatuses,
  collectTags,
  collectTypes,
  countNotes,
  type FolderNode,
} from './build-tree.ts';
import { noteRenderId, viewerRefForNote } from '../notes/viewer-ref.ts';
import { useNewNoteDialog } from '../new-note/useNewNoteDialog.ts';
import { useActiveViewerRef } from '../hooks/useActiveViewerRef.ts';
import { useShellView } from '../layout/use-shell-view.ts';
import { useTabs } from '../tabs/useTabs.ts';
import type { NoteOpKind, NoteOpTarget } from '../note-ops/note-op-target.ts';
import { noteOpTargetFromListItem } from '../note-ops/note-op-target.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { noteStatusMessageKey } from '../i18n/note-status-label.ts';
import { noteTypeMessageKeyForFilter } from '../i18n/note-type-label.ts';

interface NoteExplorerProps {
  readonly notes: readonly NoteListItem[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly onNoteOp: (kind: NoteOpKind, target: NoteOpTarget) => void;
  readonly onExportFolder: (folderPath: string, label: string) => void;
  readonly onExportNote: (ref: string, label: string) => void;
}

export function NoteExplorer({
  notes,
  loading,
  error,
  onNoteOp,
  onExportFolder,
  onExportNote,
}: NoteExplorerProps) {
  const { t } = useI18n();
  const tabState = useTabs();
  const { openNewNote } = useNewNoteDialog();
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<NoteListItem['type'] | null>(null);
  const [statusFilter, setStatusFilter] = useState<NoteListItem['status'] | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; target: NoteOpTarget } | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ x: number; y: number; folder: string } | null>(
    null,
  );
  const [folderOp, setFolderOp] = useState<{ kind: FolderOpKind; folder: string } | null>(null);

  const filtered = useMemo(() => {
    return notes.filter((note) => {
      if (typeFilter !== null && note.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== null && note.status !== statusFilter) {
        return false;
      }
      if (tagFilter !== null && !note.tags.includes(tagFilter)) {
        return false;
      }
      return true;
    });
  }, [notes, tagFilter, typeFilter, statusFilter]);

  const tree = useMemo(() => buildFolderTree(filtered), [filtered]);
  const tags = useMemo(() => collectTags(notes), [notes]);
  const types = useMemo(() => collectTypes(notes), [notes]);
  const statuses = useMemo(() => collectStatuses(notes), [notes]);
  const { ref: viewerRef } = useActiveViewerRef();
  const currentRef = useShellView() === 'notes' ? viewerRef : null;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const activeFilterCount = [tagFilter, typeFilter, statusFilter].filter(
    (value) => value !== null,
  ).length;
  const clearFilters = () => {
    setTagFilter(null);
    setTypeFilter(null);
    setStatusFilter(null);
  };
  const [tagFiltersExpanded, setTagFiltersExpanded] = useState(false);
  const visibleTagCount = 6;
  const overflowTagCount = Math.max(0, tags.length - visibleTagCount);
  const visibleTags =
    tagFiltersExpanded || overflowTagCount === 0
      ? tags
      : tags.filter((tag, index) => index < visibleTagCount || tag === tagFilter);

  const rowProps: RowProps = {
    currentRef,
    onFolderContextMenu: (event, folderPath) => {
      event.preventDefault();
      setFolderMenu({ ...menuPoint(event), folder: folderPath });
    },
    onContextMenu: (event, note) => {
      event.preventDefault();
      setMenu({ ...menuPoint(event), target: noteOpTargetFromListItem(note) });
    },
    onOpen: (note) => {
      tabState.openTab(viewerRefForNote(note), note.title, note.path, noteRenderId(note));
    },
  };

  return (
    <aside className="explorer" role="navigation" aria-label={t('web.explorer.aria')}>
      <header className="explorer__header">
        <h2 className="visually-hidden">{t('web.explorer.title')}</h2>
        <p className="explorer__count">
          {activeFilterCount > 0
            ? t('web.explorer.filteredCount', { count: filtered.length, total: notes.length })
            : noteCountText(t, notes.length)}
        </p>
        <IconButton
          icon="filter_list"
          label={
            activeFilterCount > 0
              ? t('web.explorer.filters.toggleActive', { count: activeFilterCount })
              : t('web.explorer.filters.toggle')
          }
          active={activeFilterCount > 0}
          aria-expanded={filtersOpen}
          aria-controls={filtersId}
          data-testid="explorer-filter-toggle"
          onClick={() => {
            setFiltersOpen((current) => !current);
          }}
        />
        <IconButton
          icon="create_new_folder"
          label={t('web.explorer.newFolder')}
          data-testid="explorer-new-folder"
          onClick={() => {
            setFolderOp({ kind: 'create', folder: '' });
          }}
        />
        <IconButton
          icon="add"
          label={t('web.explorer.newNote')}
          data-testid="explorer-new-note"
          onClick={() => {
            openNewNote();
          }}
        />
      </header>

      <section
        id={filtersId}
        className="explorer__filters"
        aria-label={t('web.explorer.filters.aria')}
        hidden={!filtersOpen}
      >
        {filtersOpen ? (
          <>
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                className="explorer__chip"
                aria-pressed={statusFilter === status}
                data-testid={`explorer-status-chip-${status}`}
                onClick={() => {
                  setStatusFilter(statusFilter === status ? null : status);
                }}
              >
                {t(noteStatusMessageKey(status))}
              </button>
            ))}
            {types.map((type) => {
              const typeKey = type === null ? null : noteTypeMessageKeyForFilter(type);
              const label =
                type === null
                  ? t('web.explorer.type.noType')
                  : typeKey !== null
                    ? t(typeKey)
                    : type;
              return (
                <button
                  key={type ?? 'sin-tipo'}
                  type="button"
                  className="explorer__chip"
                  aria-pressed={typeFilter === type}
                  onClick={() => {
                    setTypeFilter(typeFilter === type ? null : type);
                  }}
                >
                  {label}
                </button>
              );
            })}
            {visibleTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className="explorer__chip"
                aria-pressed={tagFilter === tag}
                onClick={() => {
                  setTagFilter(tagFilter === tag ? null : tag);
                }}
              >
                #{tag}
              </button>
            ))}
            {!tagFiltersExpanded && overflowTagCount > 0 ? (
              <button
                type="button"
                className="explorer__chip explorer__chip--overflow"
                aria-expanded={false}
                onClick={() => {
                  setTagFiltersExpanded(true);
                }}
              >
                {t('web.explorer.tagsOverflow', { count: overflowTagCount })}
              </button>
            ) : null}
            {activeFilterCount > 0 ? (
              <button
                type="button"
                className="explorer__chip explorer__chip--clear"
                onClick={clearFilters}
              >
                <Icon name="close" size={16} />
                {t('web.explorer.filters.clear')}
              </button>
            ) : null}
          </>
        ) : null}
      </section>

      {loading ? <p className="explorer__status">{t('web.explorer.loading')}</p> : null}
      {error !== null ? <p className="explorer__status explorer__status--error">{error}</p> : null}

      {folderOp !== null
        ? createPortal(
            <FolderOpsDialog
              kind={folderOp.kind}
              folder={folderOp.folder}
              onClose={() => {
                setFolderOp(null);
              }}
            />,
            document.body,
          )
        : null}

      <ExplorerFolderContextMenu
        open={folderMenu !== null}
        x={folderMenu?.x ?? 0}
        y={folderMenu?.y ?? 0}
        folder={folderMenu?.folder ?? ''}
        onClose={() => {
          setFolderMenu(null);
        }}
        onSelect={(kind, folder) => {
          setFolderOp({ kind, folder });
        }}
        onExport={(folder, label) => {
          onExportFolder(folder, label);
        }}
      />

      <ExplorerNoteContextMenu
        open={menu !== null}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        target={menu?.target ?? null}
        onClose={() => {
          setMenu(null);
        }}
        onSelect={onNoteOp}
        onExport={(target) => {
          onExportNote(target.ref, target.title);
        }}
      />

      <nav className="explorer__tree" aria-label={t('web.explorer.tree.aria')}>
        {!loading && activeFilterCount > 0 && filtered.length === 0 ? (
          <p className="explorer__status">{t('web.explorer.filters.noMatches')}</p>
        ) : null}
        {tree.notes.length > 0 ? (
          <Drawer
            label={t('web.explorer.rootDrawer')}
            count={tree.notes.length}
            testId="explorer-root-drawer"
          >
            <NoteRows notes={tree.notes} depth={0} {...rowProps} />
          </Drawer>
        ) : null}
        {tree.children.map((folder) => (
          <Drawer
            key={folder.path}
            label={folder.name}
            count={countNotes(folder)}
            testId={`explorer-folder-${folder.path}`}
            onContextMenu={(event) => {
              rowProps.onFolderContextMenu(event, folder.path);
            }}
          >
            <FolderContents node={folder} depth={0} {...rowProps} />
          </Drawer>
        ))}
      </nav>
    </aside>
  );
}

interface RowProps {
  readonly currentRef: string | null;
  readonly onOpen: (note: NoteListItem) => void;
  readonly onContextMenu: (event: MouseEvent, note: NoteListItem) => void;
  readonly onFolderContextMenu: (event: MouseEvent, folderPath: string) => void;
}

function menuPoint(event: MouseEvent): { x: number; y: number } {
  return { x: event.clientX, y: event.clientY };
}

function noteCountText(t: ReturnType<typeof useI18n>['t'], count: number): string {
  return count === 1 ? t('web.explorer.noteCountOne') : t('web.explorer.noteCount', { count });
}

function NoteCount({ count, className }: { readonly count: number; readonly className: string }) {
  const { t } = useI18n();
  return (
    <span className={className}>
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{noteCountText(t, count)}</span>
    </span>
  );
}

function Drawer({
  label,
  count,
  testId,
  onContextMenu,
  children,
}: {
  readonly label: string;
  readonly count: number;
  readonly testId: string;
  readonly onContextMenu?: (event: MouseEvent) => void;
  readonly children: ReactNode;
}) {
  return (
    <details className="explorer__drawer" open data-testid={testId}>
      <summary className="explorer__drawer-front" onContextMenu={onContextMenu}>
        <span className="explorer__drawer-label">{label}</span>
        <NoteCount count={count} className="explorer__drawer-count" />
        <Icon name="chevron_right" className="explorer__chevron" size={24} />
      </summary>
      {children}
    </details>
  );
}

function FolderContents({
  node,
  depth,
  ...rowProps
}: RowProps & { readonly node: FolderNode; readonly depth: number }) {
  return (
    <>
      <NoteRows notes={node.notes} depth={depth} {...rowProps} />
      {node.children.map((child) => (
        <details
          key={child.path}
          className="explorer__folder"
          open
          data-testid={`explorer-folder-${child.path}`}
        >
          <summary
            className={`explorer__folder-row explorer__folder-row--depth-${depthClass(depth)}`}
            onContextMenu={(event) => {
              rowProps.onFolderContextMenu(event, child.path);
            }}
          >
            <Icon name="chevron_right" className="explorer__chevron" size={18} />
            <span className="explorer__folder-name">{child.name}</span>
            <NoteCount count={countNotes(child)} className="explorer__folder-count" />
          </summary>
          <FolderContents node={child} depth={depth + 1} {...rowProps} />
        </details>
      ))}
    </>
  );
}

function depthClass(depth: number): string {
  return String(Math.min(depth, 12));
}

function NoteRows({
  notes,
  depth,
  currentRef,
  onOpen,
  onContextMenu,
}: RowProps & { readonly notes: readonly NoteListItem[]; readonly depth: number }) {
  const { t } = useI18n();
  return notes.map((note) => {
    const current =
      currentRef !== null && (currentRef === viewerRefForNote(note) || currentRef === note.path);
    return (
      <button
        key={note.path}
        type="button"
        className={`explorer__note explorer__note--depth-${depthClass(depth)}`}
        aria-current={current ? 'page' : undefined}
        title={note.title}
        onClick={() => {
          onOpen(note);
        }}
        onContextMenu={(event) => {
          onContextMenu(event, note);
        }}
        data-testid={`explorer-note-${note.path}`}
      >
        <NoteTypeIcon type={note.type} size={20} />
        <span className="explorer__note-title">{note.title}</span>
        {note.status !== 'none' ? (
          <span className="explorer__note-status" data-testid={`explorer-note-status-${note.path}`}>
            {t(noteStatusMessageKey(note.status))}
          </span>
        ) : null}
      </button>
    );
  });
}
