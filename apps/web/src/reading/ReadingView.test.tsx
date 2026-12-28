// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NoteListItem } from '../api/types.ts';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { NoteRenderFrame } from '../note/NoteRenderFrame.tsx';
import { ReadButton } from './ReadButton.tsx';
import { ReadingBar } from './ReadingBar.tsx';
import { ReadingProvider } from './ReadingProvider.tsx';
import { useReading } from './useReading.ts';

vi.mock('../note/useRenderFrameUrl.ts', () => ({
  useRenderFrameUrl: () => '/render/01NOTE?t=abc',
}));

const DECK = {
  id: '01DECK',
  path: 'deck.html',
  title: 'Deck',
  type: 'slides',
  tags: [],
  status: 'none',
  aliases: [],
} as unknown as NoteListItem;
const BOARD = { ...DECK, id: '01BOARD', path: 'board.html', type: 'dashboard' } as NoteListItem;

function Probe() {
  const { active } = useReading();
  const navigate = useNavigate();
  return (
    <>
      <output>{active ? 'reading' : 'normal'}</output>
      <button type="button" onClick={() => void navigate('/nota/other')}>
        other note
      </button>
      <button type="button" onClick={() => void navigate('/grafo')}>
        graph
      </button>
    </>
  );
}

function renderReading(path = '/nota/01NOTE') {
  const shell = (
    <ReadingProvider>
      <ReadingBar notes={[DECK, BOARD]} />
      <ReadButton />
      <Probe />
      <NoteRenderFrame
        noteId="01NOTE"
        title="Note"
        reloadGeneration={0}
        scrollSectionId={null}
        onIframeWindow={vi.fn()}
      />
    </ReadingProvider>
  );
  return renderWithI18n(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/nota/:ref" element={shell} />
        <Route path="/grafo" element={shell} />
      </Routes>
    </MemoryRouter>,
    { locale: 'en' },
  );
}

const enter = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Read' }));
};
const mode = (): string | null => screen.getByRole('status').textContent;
const option = (group: string, name: string): HTMLElement =>
  within(screen.getByRole('group', { name: group })).getByRole('button', { name });

function frameWithSpy(): { frame: HTMLIFrameElement; postMessage: ReturnType<typeof vi.fn> } {
  const frame = screen.getByTestId<HTMLIFrameElement>('note-render-frame');
  const postMessage = vi.fn();
  Object.defineProperty(frame, 'contentWindow', {
    configurable: true,
    value: { postMessage },
  });
  return { frame, postMessage };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('enters with the Read button, moves focus to the bar and returns it on the way out', () => {
  renderReading();
  expect(screen.queryByRole('button', { name: 'Open cabinet' })).toBeNull();
  enter();
  expect(mode()).toBe('reading');
  const open = screen.getByRole('button', { name: 'Open cabinet' });
  expect(open).toHaveFocus();
  fireEvent.click(open);
  expect(mode()).toBe('normal');
  expect(screen.getByRole('button', { name: 'Read' })).toHaveFocus();
});

it('leaves with Escape, but not while a dialog or a text field has the key', () => {
  renderReading();
  enter();

  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  document.body.append(dialog);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(mode()).toBe('reading');
  dialog.remove();

  const input = document.createElement('input');
  document.body.append(input);
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(mode()).toBe('reading');
  input.remove();

  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(mode()).toBe('normal');
});

it('leaves when the note reports Escape, and only trusts its own frame', () => {
  renderReading();
  const { frame } = frameWithSpy();
  enter();
  const send = (data: unknown, source: unknown): void => {
    act(() => {
      const event = new MessageEvent('message', { data });
      Object.defineProperty(event, 'source', { value: source });
      window.dispatchEvent(event);
    });
  };
  send({ type: 'gaveta:escape' }, window);
  send({ type: 'gaveta:other' }, frame.contentWindow);
  send(null, frame.contentWindow);
  expect(mode()).toBe('reading');
  send({ type: 'gaveta:escape' }, frame.contentWindow);
  expect(mode()).toBe('normal');
});

it('stays on between notes and ends when leaving for the graph', () => {
  renderReading();
  enter();
  fireEvent.click(screen.getByRole('button', { name: 'other note' }));
  expect(mode()).toBe('reading');
  fireEvent.click(screen.getByRole('button', { name: 'graph' }));
  expect(mode()).toBe('normal');
  fireEvent.click(screen.getByRole('button', { name: 'other note' }));
  expect(mode()).toBe('normal');
});

it('marks the current choice in each labelled group and remembers changes', () => {
  renderReading();
  enter();
  expect(option('Text', 'Medium')).toHaveAttribute('aria-pressed', 'true');
  expect(option('Width', 'Medium')).toHaveAttribute('aria-pressed', 'true');
  expect(option('Font', 'Serif')).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(option('Text', 'Largest'));
  fireEvent.click(option('Width', 'Wide'));
  fireEvent.click(option('Font', 'Sans'));
  expect(option('Text', 'Largest')).toHaveAttribute('aria-pressed', 'true');
  expect(option('Text', 'Medium')).toHaveAttribute('aria-pressed', 'false');
  expect(JSON.parse(localStorage.getItem('gaveta.readingSettings') ?? '')).toEqual({
    size: 'largest',
    width: 'wide',
    font: 'sans',
  });
});

it('uses the app theme preference for the paper', () => {
  renderReading();
  enter();
  fireEvent.click(option('Paper', 'Dark'));
  expect(option('Paper', 'Dark')).toHaveAttribute('aria-pressed', 'true');
  expect(localStorage.getItem('gaveta.themePreference')).toBe('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('posts the settings to the note on load and on change without remounting it', () => {
  renderReading();
  const { frame, postMessage } = frameWithSpy();
  fireEvent.load(frame);
  expect(postMessage).toHaveBeenCalledWith(
    { type: 'gaveta:reading', size: 'medium', width: 'medium', font: 'serif' },
    '*',
  );
  enter();
  fireEvent.click(option('Text', 'Small'));
  expect(postMessage).toHaveBeenLastCalledWith(
    { type: 'gaveta:reading', size: 'small', width: 'medium', font: 'serif' },
    '*',
  );
  expect(screen.getByTestId('note-render-frame')).toBe(frame);
});

it('offers only the controls that change the kind of note on screen', () => {
  const groups = (): (string | null)[] =>
    screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'));
  renderReading('/nota/01DECK');
  enter();
  expect(groups()).toEqual(['Text', 'Font', 'Paper']);
  cleanup();
  renderReading('/nota/01BOARD');
  enter();
  expect(groups()).toEqual(['Paper']);
});
