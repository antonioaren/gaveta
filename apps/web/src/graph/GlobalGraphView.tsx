import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { GraphNodeView } from '../api/types.ts';
import { graphNodeKey, viewerRefForGraphNode } from '../connections/graph-ref.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { useNewNoteDialog } from '../new-note/useNewNoteDialog.ts';
import { isNoteUlid } from '../notes/viewer-ref.ts';
import { useTabs } from '../tabs/useTabs.ts';
import { IconButton } from '../ui/IconButton.tsx';
import {
  applyClientGraphFilters,
  collectFolders,
  collectRels,
  collectTags,
  isTagNodeKey,
  type GraphFilterState,
} from './filter-graph.ts';
import { ghostCreateCommand } from './ghost-create-command.ts';
import { GraphBoard } from './GraphBoard.tsx';
import { GraphFilters } from './GraphFilters.tsx';
import { useGlobalGraph } from './useGlobalGraph.ts';

function emptyFilters(): GraphFilterState {
  return {
    type: null,
    status: null,
    tag: null,
    rel: null,
    folder: null,
    hideOrphans: false,
    showTagNodes: false,
  };
}

export function GlobalGraphView() {
  const { t } = useI18n();
  const [filters, setFilters] = useState<GraphFilterState>(emptyFilters);
  const { graph, loading, error } = useGlobalGraph(filters);
  const tabState = useTabs();
  const { openNewNote } = useNewNoteDialog();
  const navigate = useNavigate();
  const [selectedGhost, setSelectedGhost] = useState<GraphNodeView | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const rawView = useMemo(() => {
    if (graph === null) {
      return { nodes: [], edges: [] };
    }
    return { nodes: graph.nodes, edges: graph.edges };
  }, [graph]);

  const folderOptions = useMemo(() => collectFolders(rawView.nodes), [rawView.nodes]);
  const tagOptions = useMemo(() => collectTags(rawView.nodes), [rawView.nodes]);
  const relOptions = useMemo(() => collectRels(rawView.edges), [rawView.edges]);

  const view = useMemo(
    () =>
      applyClientGraphFilters(rawView, graphNodeKey, {
        hideOrphans: filters.hideOrphans,
        showTagNodes: filters.showTagNodes,
      }),
    [rawView, filters.hideOrphans, filters.showTagNodes],
  );

  const openNote = (node: GraphNodeView) => {
    if (isTagNodeKey(node.id ?? '')) {
      return;
    }
    if (node.ghost) {
      setSelectedGhost(node);
      setCopyStatus(null);
      return;
    }
    const ref = viewerRefForGraphNode(node);
    if (ref === null) {
      return;
    }
    const noteId = node.id !== null && isNoteUlid(node.id) ? node.id : null;
    tabState.openTab(ref, node.title, node.path ?? ref, noteId);
    void navigate(noteId !== null ? `/nota/${noteId}` : `/nota/${encodeURIComponent(ref)}`);
  };

  const copyGhostCommand = async () => {
    if (selectedGhost === null) {
      return;
    }
    const command = ghostCreateCommand(selectedGhost.title);
    try {
      await navigator.clipboard.writeText(command);
      setCopyStatus(t('web.graph.copySuccess'));
    } catch {
      setCopyStatus(command);
    }
  };

  return (
    <div className="graph-view">
      <header className="graph-view__header">
        <div className="graph-view__heading">
          <h1 className="graph-view__title">{t('web.graph.title')}</h1>
          <p className="graph-view__hint">
            {t('web.graph.stats', { nodes: view.nodes.length, edges: view.edges.length })}
          </p>
          <p className="graph-view__hint">{t('web.graph.hint')}</p>
        </div>
        <GraphFilters
          filters={filters}
          onChange={setFilters}
          folderOptions={folderOptions}
          tagOptions={tagOptions}
          relOptions={relOptions}
        />
      </header>

      {loading ? (
        <p className="graph-view__status" role="status">
          {t('web.graph.loading')}
        </p>
      ) : error !== null ? (
        <p className="graph-view__status graph-view__status--error" role="alert">
          {error}
        </p>
      ) : (
        <GraphBoard
          nodes={view.nodes}
          edges={view.edges}
          selectedKey={selectedGhost === null ? null : graphNodeKey(selectedGhost)}
          onOpen={openNote}
        >
          {selectedGhost !== null ? (
            <section
              className="graph-view__ghost"
              aria-label={t('web.graph.ghost.aria')}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
            >
              <IconButton
                icon="close"
                label={t('web.common.close')}
                className="graph-view__ghost-close"
                onClick={() => {
                  setSelectedGhost(null);
                }}
              />
              <h2 className="graph-view__ghost-title">{selectedGhost.title}</h2>
              <p className="graph-view__ghost-hint">{t('web.graph.ghost.hint')}</p>
              <div className="graph-view__ghost-actions">
                <button
                  type="button"
                  className="ui-btn ui-btn--primary ui-btn--md"
                  onClick={() => {
                    openNewNote({
                      title: selectedGhost.title,
                      replaceTabRef: selectedGhost.title,
                    });
                  }}
                >
                  {t('web.common.createNote')}
                </button>
                <button
                  type="button"
                  className="ui-btn ui-btn--ghost ui-btn--md"
                  onClick={() => void copyGhostCommand()}
                >
                  {t('web.graph.copyCli')}
                </button>
              </div>
              {copyStatus !== null ? (
                <p className="graph-view__ghost-command" role="status">
                  {copyStatus}
                </p>
              ) : null}
            </section>
          ) : null}
        </GraphBoard>
      )}
    </div>
  );
}
