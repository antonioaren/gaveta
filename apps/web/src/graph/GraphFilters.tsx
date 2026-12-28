import type { Dispatch, SetStateAction } from 'react';
import type { NoteLifecycleStatus } from '../api/types.ts';
import { noteStatusMessageKey } from '../i18n/note-status-label.ts';
import { noteTypeMessageKey } from '../i18n/note-type-label.ts';
import { useI18n } from '../i18n/useI18n.ts';
import type { CreateNoteType } from '../new-note/note-types.ts';
import type { GraphFilterState } from './filter-graph.ts';

const FILTER_TYPES: readonly CreateNoteType[] = ['doc', 'slides', 'todo'];

const FILTER_STATUSES: readonly NoteLifecycleStatus[] = [
  'none',
  'active',
  'on-hold',
  'completed',
  'dropped',
];

interface GraphFiltersProps {
  readonly filters: GraphFilterState;
  readonly onChange: Dispatch<SetStateAction<GraphFilterState>>;
  readonly folderOptions: readonly string[];
  readonly tagOptions: readonly string[];
  readonly relOptions: readonly string[];
}

export function GraphFilters({
  filters,
  onChange,
  folderOptions,
  tagOptions,
  relOptions,
}: GraphFiltersProps) {
  const { t } = useI18n();
  return (
    <div className="graph-view__filters" aria-label={t('web.graph.filters.aria')}>
      <label className="field">
        <span className="field__label">{t('web.common.type')}</span>
        <select
          className="ui-select"
          value={filters.type ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onChange((current) => ({ ...current, type: value.length === 0 ? null : value }));
          }}
        >
          <option value="">{t('web.common.allMasculine')}</option>
          {FILTER_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(noteTypeMessageKey(type))}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field__label">{t('web.graph.field.status')}</span>
        <select
          className="ui-select"
          data-testid="graph-filter-status"
          value={filters.status ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onChange((current) => ({
              ...current,
              status: value.length === 0 ? null : value,
            }));
          }}
        >
          <option value="">{t('web.common.allMasculine')}</option>
          {FILTER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(noteStatusMessageKey(status))}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field__label">{t('web.graph.field.folder')}</span>
        <select
          className="ui-select"
          value={filters.folder ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onChange((current) => ({
              ...current,
              folder: value.length === 0 ? null : value,
            }));
          }}
        >
          <option value="">{t('web.common.allFeminine')}</option>
          {folderOptions.map((folder) => (
            <option key={folder} value={folder}>
              {folder}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field__label">{t('web.common.tag')}</span>
        <select
          className="ui-select"
          value={filters.tag ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onChange((current) => ({ ...current, tag: value.length === 0 ? null : value }));
          }}
        >
          <option value="">{t('web.common.allFeminine')}</option>
          {tagOptions.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field__label">{t('web.graph.field.rel')}</span>
        <select
          className="ui-select"
          value={filters.rel ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onChange((current) => ({ ...current, rel: value.length === 0 ? null : value }));
          }}
        >
          <option value="">{t('web.common.allFeminine')}</option>
          {relOptions.map((rel) => (
            <option key={rel} value={rel}>
              {rel}
            </option>
          ))}
        </select>
      </label>
      <label className="field field--checkbox">
        <input
          type="checkbox"
          checked={filters.hideOrphans}
          onChange={(event) => {
            onChange((current) => ({ ...current, hideOrphans: event.target.checked }));
          }}
        />
        <span>{t('web.graph.filter.hideOrphans')}</span>
      </label>
      <label className="field field--checkbox">
        <input
          type="checkbox"
          checked={filters.showTagNodes}
          onChange={(event) => {
            onChange((current) => ({ ...current, showTagNodes: event.target.checked }));
          }}
        />
        <span>{t('web.graph.filter.showTagNodes')}</span>
      </label>
    </div>
  );
}
