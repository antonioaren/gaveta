import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MessageKey } from '@gaveta/i18n';
import type { ListedTaskView } from '../api/types.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { viewerRefForNote } from '../notes/viewer-ref.ts';
import { useTabs } from '../tabs/useTabs.ts';
import { Icon, NoteTypeIcon } from '../ui/Icon.tsx';
import {
  type TaskPriorityFilter,
  type TaskStatusFilter,
  type TaskViewFilters,
} from './build-tasks-api-path.ts';
import { formatDueDate } from './format-due.ts';
import { useAggregatedTasks } from './useAggregatedTasks.ts';

function emptyFilters(): TaskViewFilters {
  return {
    status: 'all',
    priority: 'all',
    dueAfter: '',
    dueBefore: '',
  };
}

const PRIORITIES: Readonly<
  Record<string, { readonly steps: number; readonly labelKey: MessageKey } | undefined>
> = {
  high: { steps: 3, labelKey: 'web.tasks.priority.high' },
  medium: { steps: 2, labelKey: 'web.tasks.priority.medium' },
  low: { steps: 1, labelKey: 'web.tasks.priority.low' },
};

function TaskPriority({ priority }: { readonly priority: string | null }) {
  const { t } = useI18n();
  const level = priority === null ? undefined : PRIORITIES[priority];
  if (level === undefined) {
    return <span className="tasks-view__empty">{t('web.tasks.noPriority')}</span>;
  }
  return (
    <span className="tasks-view__priority">
      <span className="tasks-view__steps" aria-hidden="true">
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            className={`tasks-view__step${step <= level.steps ? ' tasks-view__step--on' : ''}`}
          />
        ))}
      </span>
      {t(level.labelKey)}
    </span>
  );
}

export function AggregatedTasksView() {
  const { t, locale } = useI18n();
  const [filters, setFilters] = useState<TaskViewFilters>(emptyFilters);
  const { tasks, loading, error } = useAggregatedTasks(filters);
  const tabState = useTabs();
  const navigate = useNavigate();

  const openCount = tasks.filter((task) => !task.checked).length;
  const showRows = !loading && error === null && tasks.length > 0;

  const openSourceNote = (task: ListedTaskView) => {
    const ref = viewerRefForNote({
      id: task.noteId,
      path: task.path,
      title: task.noteTitle,
      type: task.noteType,
      tags: [],
      status: 'none',
      aliases: [],
    });
    tabState.openTab(ref, task.noteTitle, task.path, task.noteId);
    void navigate(`/nota/${encodeURIComponent(ref)}`);
  };

  return (
    <div className="tasks-view">
      <header className="tasks-view__header">
        <div className="tasks-view__heading">
          <h1 className="tasks-view__title">{t('web.tasks.title')}</h1>
          {showRows ? (
            <p className="tasks-view__summary">
              {t('web.tasks.summary', { open: openCount, done: tasks.length - openCount })}
            </p>
          ) : null}
        </div>
        <div className="tasks-view__filters" aria-label={t('web.tasks.filters.aria')}>
          <label>
            <span>{t('web.tasks.status.label')}</span>
            <select
              className="ui-select"
              value={filters.status}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  status: event.target.value as TaskStatusFilter,
                }));
              }}
            >
              <option value="all">{t('web.tasks.status.all')}</option>
              <option value="open">{t('web.tasks.status.open')}</option>
              <option value="done">{t('web.tasks.status.done')}</option>
            </select>
          </label>
          <label>
            <span>{t('web.tasks.priority.label')}</span>
            <select
              className="ui-select"
              value={filters.priority}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  priority: event.target.value as TaskPriorityFilter,
                }));
              }}
            >
              <option value="all">{t('web.tasks.priority.all')}</option>
              <option value="high">{t('web.tasks.priority.high')}</option>
              <option value="medium">{t('web.tasks.priority.medium')}</option>
              <option value="low">{t('web.tasks.priority.low')}</option>
            </select>
          </label>
          <label>
            <span>{t('web.tasks.dueFrom')}</span>
            <input
              type="date"
              value={filters.dueAfter}
              onChange={(event) => {
                setFilters((current) => ({ ...current, dueAfter: event.target.value }));
              }}
            />
          </label>
          <label>
            <span>{t('web.tasks.dueTo')}</span>
            <input
              type="date"
              value={filters.dueBefore}
              onChange={(event) => {
                setFilters((current) => ({ ...current, dueBefore: event.target.value }));
              }}
            />
          </label>
        </div>
      </header>
      {loading ? (
        <p className="tasks-view__status" role="status">
          {t('web.tasks.loading')}
        </p>
      ) : null}
      {error !== null ? (
        <p className="tasks-view__status tasks-view__status--error" role="alert">
          {error}
        </p>
      ) : null}
      {!loading && error === null && tasks.length === 0 ? (
        <p className="tasks-view__status" role="status">
          {t('web.tasks.empty')}
        </p>
      ) : null}
      {showRows ? (
        // The explicit roles keep the table for screen readers when narrow screens restack it.
        <table className="tasks-view__table" role="table" aria-label={t('web.tasks.table.aria')}>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">
                {t('web.tasks.column.task')}
              </th>
              <th scope="col" role="columnheader">
                {t('web.tasks.column.due')}
              </th>
              <th scope="col" role="columnheader">
                {t('web.tasks.column.priority')}
              </th>
              <th scope="col" role="columnheader">
                {t('web.tasks.column.note')}
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {tasks.map((task) => (
              <tr key={`${task.path}:${task.taskId ?? task.text}`} role="row">
                <td role="cell" className="tasks-view__cell--task">
                  <span
                    className={`tasks-view__task${task.checked ? ' tasks-view__task--done' : ''}`}
                  >
                    <Icon name={task.checked ? 'check_box' : 'check_box_outline_blank'} />
                    <span className="visually-hidden">
                      {t(task.checked ? 'web.tasks.state.done' : 'web.tasks.state.open')}
                      {': '}
                    </span>
                    <span className="tasks-view__text">{task.text}</span>
                  </span>
                </td>
                <td role="cell">
                  {task.due === null || task.due.length === 0 ? (
                    <span className="tasks-view__empty">{t('web.tasks.noDate')}</span>
                  ) : (
                    <time dateTime={task.due}>{formatDueDate(task.due, locale)}</time>
                  )}
                </td>
                <td role="cell">
                  <TaskPriority priority={task.priority} />
                </td>
                <td role="cell">
                  <button
                    type="button"
                    className="tasks-view__note-link"
                    aria-label={t('web.tasks.openNote', { title: task.noteTitle })}
                    onClick={() => {
                      openSourceNote(task);
                    }}
                  >
                    <NoteTypeIcon type={task.noteType} />
                    <span>{task.noteTitle}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
