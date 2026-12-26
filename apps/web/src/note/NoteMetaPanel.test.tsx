// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import * as metaWrite from '../api/meta-write.ts';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import * as readNote from '../api/read-note.ts';
import { NoteMetaPanel } from './NoteMetaPanel.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('keeps the saved indicator when live index metadata updates after save', async () => {
  const readSpy = vi.spyOn(readNote, 'fetchNoteRead');
  readSpy.mockResolvedValue({ hash: 'hash-1', title: 'Nota', path: 'nota.html' });

  const postSpy = vi.spyOn(metaWrite, 'postNoteMeta');
  postSpy.mockResolvedValue({
    id: '01NOTE',
    path: 'nota.html',
    hash: 'hash-2',
    title: 'Nota',
    type: 'note',
  });

  const user = userEvent.setup();
  const { rerender } = renderWithI18n(
    <NoteMetaPanel noteRef="nota" initialTags={[]} initialAliases={[]} />,
  );

  await user.click(screen.getByTestId('note-meta-edit'));
  await waitFor(() => {
    expect(screen.getByTestId('note-meta-save')).toBeEnabled();
  });

  await user.type(screen.getByTestId('note-meta-tags'), 'e2e');
  await user.click(screen.getByTestId('note-meta-save'));

  await waitFor(() => {
    expect(screen.getByTestId('note-meta-saved')).toBeVisible();
  });

  rerender(<NoteMetaPanel noteRef="nota" initialTags={['e2e']} initialAliases={[]} />);

  expect(screen.getByTestId('note-meta-saved')).toBeVisible();
});

it('shows tags and aliases in one line and opens the form on request', async () => {
  vi.spyOn(readNote, 'fetchNoteRead').mockResolvedValue({
    hash: 'hash-1',
    title: 'Nota',
    path: 'nota.html',
  });
  const user = userEvent.setup();
  renderWithI18n(
    <NoteMetaPanel noteRef="nota" initialTags={['demo', 'guide']} initialAliases={['Handbook']} />,
    { locale: 'en' },
  );

  expect(screen.getByRole('list', { name: 'Tags' })).toHaveTextContent('demoguide');
  expect(screen.getByText('Also called Handbook')).toBeInTheDocument();
  expect(screen.queryByTestId('note-meta-tags')).toBeNull();

  const edit = screen.getByTestId('note-meta-edit');
  expect(edit).toHaveAttribute('aria-expanded', 'false');
  await user.click(edit);
  expect(edit).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByTestId('note-meta-tags')).toHaveValue('demo, guide');
  expect(screen.getByTestId('note-meta-aliases')).toHaveValue('Handbook');

  await user.click(edit);
  expect(screen.queryByTestId('note-meta-tags')).toBeNull();
});

it('fills the form with the tags the note has when it opens', async () => {
  vi.spyOn(readNote, 'fetchNoteRead').mockResolvedValue({
    hash: 'hash-1',
    title: 'Nota',
    path: 'nota.html',
  });
  const user = userEvent.setup();
  const { rerender } = renderWithI18n(
    <NoteMetaPanel noteRef="nota" initialTags={['old']} initialAliases={[]} />,
  );
  rerender(<NoteMetaPanel noteRef="nota" initialTags={['new']} initialAliases={[]} />);
  await user.click(screen.getByTestId('note-meta-edit'));
  expect(screen.getByTestId('note-meta-tags')).toHaveValue('new');
});
