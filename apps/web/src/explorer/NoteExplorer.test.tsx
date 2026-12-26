// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { NoteListItem } from '../api/types.ts';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { NewNoteDialogProvider } from '../new-note/NewNoteDialogProvider.tsx';
import { TabProvider } from '../tabs/TabContext.tsx';
import { NoteExplorer } from './NoteExplorer.tsx';

function note(overrides: Partial<NoteListItem> & Pick<NoteListItem, 'path'>): NoteListItem {
  return {
    id: null,
    title: overrides.path,
    type: 'doc',
    status: 'none',
    tags: [],
    aliases: [],
    ...overrides,
  };
}

const HANDBOOK_ID = '01M5HGV8800000000000000001';

const NOTES: readonly NoteListItem[] = [
  note({ path: 'handbook.html', id: HANDBOOK_ID, title: 'Handbook', tags: ['guide'] }),
  note({ path: 'loose.html', title: 'Loose', type: 'todo', status: 'active' }),
  note({ path: 'projects/roadmap.html', title: 'Roadmap', type: 'slides' }),
  note({ path: 'projects/platform/runbook.html', title: 'Runbook' }),
];

function renderExplorer(entry = '/') {
  const explorer = (
    <NoteExplorer
      notes={NOTES}
      loading={false}
      error={null}
      onNoteOp={vi.fn()}
      onExportFolder={vi.fn()}
      onExportNote={vi.fn()}
    />
  );
  return renderWithI18n(
    <MemoryRouter initialEntries={[entry]}>
      <TabProvider>
        <NewNoteDialogProvider>
          <Routes>
            {['/', '/nota/:ref', '/grafo'].map((path) => (
              <Route key={path} path={path} element={explorer} />
            ))}
          </Routes>
        </NewNoteDialogProvider>
      </TabProvider>
    </MemoryRouter>,
    { locale: 'en' },
  );
}

afterEach(cleanup);

it('marks the open note as current when its tab uses the note id', async () => {
  renderExplorer();
  const row = screen.getByTestId('explorer-note-handbook.html');
  expect(row).not.toHaveAttribute('aria-current');

  await userEvent.click(row);

  expect(screen.getByTestId('explorer-note-handbook.html')).toHaveAttribute('aria-current', 'page');
  expect(screen.getByTestId('explorer-note-loose.html')).not.toHaveAttribute('aria-current');
});

it.each([
  ['id', `/nota/${HANDBOOK_ID}`],
  ['path', '/nota/handbook.html'],
])('marks the current note when the address holds its %s', (_kind, entry) => {
  renderExplorer(entry);
  expect(screen.getByTestId('explorer-note-handbook.html')).toHaveAttribute('aria-current', 'page');
});

it('marks no note as current in the graph view', () => {
  renderExplorer('/grafo');
  expect(screen.getByTestId('explorer-note-handbook.html')).not.toHaveAttribute('aria-current');
});

it('files root notes in a Vault drawer and each top folder in its own drawer', () => {
  renderExplorer();
  const vault = screen.getByTestId('explorer-root-drawer');
  expect(vault).toHaveAttribute('open');
  expect(within(vault).getByText('Vault')).toBeInTheDocument();
  expect(within(vault).getByText('2 notes')).toBeInTheDocument();
  expect(within(vault).getByTestId('explorer-note-handbook.html')).toBeInTheDocument();
  expect(within(vault).queryByTestId('explorer-note-projects/roadmap.html')).toBeNull();

  const projects = screen.getByTestId('explorer-folder-projects');
  expect(projects).toHaveAttribute('open');
  expect(within(projects).getByText('2 notes')).toBeInTheDocument();
  const platform = within(projects).getByTestId('explorer-folder-projects/platform');
  expect(within(platform).getByText('1 note')).toBeInTheDocument();
  expect(platform).not.toHaveClass('explorer__drawer');
});

it('keeps the filters closed until asked and shows when one is active', async () => {
  renderExplorer();
  const user = userEvent.setup();
  const toggle = screen.getByTestId('explorer-filter-toggle');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).toHaveAccessibleName('Filter notes');
  expect(screen.queryByTestId('explorer-status-chip-active')).toBeNull();

  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await user.click(screen.getByTestId('explorer-status-chip-active'));
  expect(screen.getByTestId('explorer-status-chip-active')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByTestId('explorer-note-handbook.html')).toBeNull();

  await user.click(toggle);
  expect(screen.queryByTestId('explorer-status-chip-active')).toBeNull();
  expect(toggle).toHaveAccessibleName('Filter notes, 1 active');
  expect(screen.getByText('1 of 4 notes')).toBeInTheDocument();

  await user.click(toggle);
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getByTestId('explorer-note-handbook.html')).toBeInTheDocument();
  expect(toggle).toHaveAccessibleName('Filter notes');
});

it('filters by type and tag', async () => {
  renderExplorer();
  const user = userEvent.setup();
  await user.click(screen.getByTestId('explorer-filter-toggle'));
  await user.click(screen.getByRole('button', { name: '#guide' }));
  expect(screen.queryByTestId('explorer-note-loose.html')).toBeNull();
  await user.click(screen.getByRole('button', { name: '#guide' }));
  await user.click(screen.getByRole('button', { name: 'Slides' }));
  expect(screen.queryByTestId('explorer-root-drawer')).toBeNull();
  expect(screen.getByTestId('explorer-note-projects/roadmap.html')).toBeInTheDocument();
});

it('opens the folder and note menus, and Escape closes them', async () => {
  renderExplorer();
  fireEvent.contextMenu(screen.getByText('projects'));
  expect(screen.getByTestId('explorer-folder-context-menu')).toBeInTheDocument();
  expect(screen.getByTestId('explorer-folder-export')).toHaveFocus();
  await userEvent.keyboard('{Escape}');
  await waitFor(() => {
    expect(screen.queryByTestId('explorer-folder-context-menu')).toBeNull();
  });

  fireEvent.contextMenu(screen.getByTestId('explorer-note-loose.html'));
  expect(screen.getByTestId('explorer-context-rename')).toBeInTheDocument();
});
