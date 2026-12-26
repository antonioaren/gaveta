import { useMemo, useState, type ReactNode } from 'react';
import type { NoteListItem } from '../api/types.ts';
import { Icon, NoteTypeIcon } from '../ui/Icon.tsx';
import { linkAllMentions } from '../api/mentions-link.ts';
import { useActiveViewerRef } from '../hooks/useActiveViewerRef.ts';
import { useConnectionsData } from '../hooks/useConnectionsData.ts';
import { isNoteUlid } from '../notes/viewer-ref.ts';
import { useTabs } from '../tabs/useTabs.ts';
import { LocalGraph } from './LocalGraph.tsx';
import { plainTextFromContext } from './plain-text.ts';
import { viewerRefForBacklink, viewerRefForOutgoing } from './link-ref.ts';
import { useI18n } from '../i18n/useI18n.ts';

export function ConnectionsPanel() {
  const { t } = useI18n();
  const { ref } = useActiveViewerRef();
  const { links, backlinks, mentions, graph, loading, error, reload } = useConnectionsData(ref);
  const tabState = useTabs();
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const types = useMemo(() => {
    const byRef = new Map<string, NoteListItem['type']>();
    for (const node of graph?.nodes ?? []) {
      for (const key of [node.id, node.path]) {
        if (key !== null) {
          byRef.set(key, node.type);
        }
      }
    }
    return byRef;
  }, [graph]);
  const typeOf = (id: string | null, path: string | null): NoteListItem['type'] =>
    types.get(id ?? '') ?? types.get(path ?? '') ?? null;

  const navigateTo = (
    targetRef: string,
    title: string,
    targetPath: string,
    noteId: string | null,
  ) => {
    const id = noteId ?? (isNoteUlid(targetRef) ? targetRef : null);
    tabState.openTab(targetRef, title, targetPath, id);
  };

  return (
    <aside className="connections" aria-label={t('web.connections.aria')}>
      <h2 className="visually-hidden">{t('web.connections.title')}</h2>
      <div className="connections__body">
        {ref === null ? (
          <p className="connections__empty">{t('web.connections.empty.openNote')}</p>
        ) : loading ? (
          <p className="connections__status" role="status">
            {t('web.connections.loading')}
          </p>
        ) : error !== null ? (
          <p className="connections__status connections__status--error" role="alert">
            {error}
          </p>
        ) : (
          <>
            <RailSection id="connections-graph" title={t('web.connections.graph.title')}>
              {graph === null ? (
                <p className="connections__empty">{t('web.connections.graph.empty')}</p>
              ) : (
                <LocalGraph
                  nodes={graph.nodes}
                  edges={graph.edges}
                  centerRef={ref}
                  onNavigate={navigateTo}
                />
              )}
            </RailSection>

            <RailSection
              id="connections-backlinks"
              title={t('web.connections.backlinks.title')}
              count={backlinks?.backlinks.length ?? 0}
            >
              {backlinks === null || backlinks.backlinks.length === 0 ? (
                <p className="connections__empty">{t('web.connections.backlinks.empty')}</p>
              ) : (
                <ul
                  className="connections__list connections__list--backlinks"
                  aria-label={t('web.connections.backlinks.ariaList')}
                >
                  {backlinks.backlinks.map((link, index) => {
                    const sourceRef = viewerRefForBacklink(link);
                    const key = `${link.sourcePath}-${String(index)}`;
                    const context = plainTextFromContext(link.context);
                    return (
                      <li key={key} className="connections__backlink">
                        <button
                          type="button"
                          className="connections__link"
                          disabled={sourceRef === null}
                          onClick={() => {
                            if (sourceRef === null) {
                              return;
                            }
                            const noteId =
                              link.sourceId !== null && isNoteUlid(link.sourceId)
                                ? link.sourceId
                                : null;
                            navigateTo(sourceRef, link.sourceTitle, link.sourcePath, noteId);
                          }}
                        >
                          <span className="connections__link-layout">
                            <LinkIcon type={typeOf(link.sourceId, link.sourcePath)} />
                            <span className="connections__link-title">{link.sourceTitle}</span>
                          </span>
                        </button>
                        {context.length > 0 ? (
                          <p className="connections__context">{context}</p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </RailSection>

            <RailSection
              id="connections-outgoing"
              title={t('web.connections.outgoing.title')}
              count={links?.links.length ?? 0}
            >
              {links === null || links.links.length === 0 ? (
                <p className="connections__empty">{t('web.connections.outgoing.empty')}</p>
              ) : (
                <ul className="connections__list">
                  {links.links.map((link, index) => {
                    const targetRef = viewerRefForOutgoing(link);
                    const key = `${link.target.title}-${String(index)}`;
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          className="connections__link"
                          disabled={targetRef === null}
                          onClick={() => {
                            if (targetRef === null) {
                              return;
                            }
                            const noteId =
                              link.target.id !== null && isNoteUlid(link.target.id)
                                ? link.target.id
                                : null;
                            navigateTo(
                              targetRef,
                              link.target.title,
                              link.target.path ?? targetRef,
                              noteId,
                            );
                          }}
                        >
                          <span className="connections__link-layout">
                            <LinkIcon type={typeOf(link.target.id, link.target.path)} />
                            <span className="connections__link-title">{link.target.title}</span>
                          </span>
                          {link.rel !== null && link.rel.length > 0 ? (
                            <span className="connections__rel">{link.rel}</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </RailSection>

            <RailSection
              id="connections-mentions"
              title={t('web.connections.mentions.title')}
              count={mentions?.mentions.length ?? 0}
            >
              <div className="connections__section-header">
                {mentions !== null && mentions.mentions.length > 0 ? (
                  <button
                    type="button"
                    className="ui-btn ui-btn--ghost ui-btn--sm connections__link-action"
                    disabled={linking}
                    onClick={() => {
                      void (async () => {
                        setLinking(true);
                        setLinkError(null);
                        try {
                          await linkAllMentions(ref, mentions.mentions);
                          reload();
                        } catch {
                          setLinkError(t('web.connections.mentions.linkError'));
                        } finally {
                          setLinking(false);
                        }
                      })();
                    }}
                  >
                    {linking
                      ? t('web.connections.mentions.linking')
                      : t('web.connections.mentions.link')}
                  </button>
                ) : null}
              </div>
              {linkError !== null ? (
                <p className="connections__status connections__status--error" role="alert">
                  {linkError}
                </p>
              ) : null}
              {mentions === null || mentions.mentions.length === 0 ? (
                <p className="connections__empty">{t('web.connections.mentions.empty')}</p>
              ) : (
                <ul
                  className="connections__list connections__list--mentions"
                  aria-label={t('web.connections.mentions.ariaList')}
                >
                  {mentions.mentions.map((mention, index) => {
                    const sourceRef = mention.sourcePath;
                    const key = `${mention.sourcePath}-${mention.text}-${String(index)}`;
                    const context = plainTextFromContext(mention.context);
                    return (
                      <li key={key} className="connections__mention">
                        <button
                          type="button"
                          className="connections__link"
                          onClick={() => {
                            const noteId =
                              mention.sourceId !== null && isNoteUlid(mention.sourceId)
                                ? mention.sourceId
                                : null;
                            navigateTo(sourceRef, mention.sourceTitle, mention.sourcePath, noteId);
                          }}
                        >
                          <span className="connections__link-layout">
                            <LinkIcon type={typeOf(mention.sourceId, mention.sourcePath)} />
                            <span className="connections__link-title">{mention.sourceTitle}</span>
                          </span>
                        </button>
                        {context.length > 0 ? (
                          <p className="connections__context">{context}</p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </RailSection>
          </>
        )}
      </div>
    </aside>
  );
}

function LinkIcon({ type }: { readonly type: NoteListItem['type'] }) {
  return type === null ? (
    <Icon name="arrow_outward" className="connections__link-icon" size={20} />
  ) : (
    <NoteTypeIcon type={type} size={20} />
  );
}

function RailSection({
  id,
  title,
  count,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly count?: number;
  readonly children: ReactNode;
}) {
  return (
    <details className="connections__section" open>
      <summary className="connections__section-summary" id={id}>
        <h3 className="rail-title">
          {title}
          {count === undefined ? null : <span className="rail-title__count">{count}</span>}
        </h3>
        <Icon name="chevron_right" className="connections__chevron" size={20} />
      </summary>
      {children}
    </details>
  );
}
