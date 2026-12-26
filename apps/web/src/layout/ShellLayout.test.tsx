// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setSessionToken, clearSessionToken } from '../auth/session-token.ts';

vi.mock('../graph/GlobalGraphView.tsx', () => ({ GlobalGraphView: () => <div>graph</div> }));
vi.mock('../tasks/AggregatedTasksView.tsx', () => ({
  AggregatedTasksView: () => <div>tasks</div>,
}));
vi.mock('../note/NotePane.tsx', () => ({
  NotePane: () => <div aria-label="Área de nota" />,
}));

import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { ShellLayout } from './ShellLayout.tsx';

beforeEach(() => {
  clearSessionToken();
  setSessionToken('test-token');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearSessionToken();
});

function stubApi(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input) => {
      const path =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (path.includes('/api/doctor')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ok: true,
              schemaVersion: 1,
              data: { ok: true, findings: [] },
            }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            ok: true,
            schemaVersion: 1,
            data: {
              links: [],
              backlinks: [],
              mentions: [],
              nodes: [],
              edges: [],
              notes: [
                {
                  id: '01NOTE',
                  path: 'demo.html',
                  title: 'Demo',
                  type: 'doc',
                  tags: ['alpha'],
                  status: 'none',
                  aliases: [],
                },
              ],
            },
          }),
      } as Response);
    }),
  );
}

function renderShell(entry: string, locale: 'en' | 'es' = 'en'): void {
  renderWithI18n(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        {['/', '/nota/:ref', '/grafo', '/tareas'].map((path) => (
          <Route key={path} path={path} element={<ShellLayout />} />
        ))}
      </Routes>
      <Address />
    </MemoryRouter>,
    { locale },
  );
}

function Address() {
  return <output data-testid="address">{useLocation().pathname}</output>;
}

it('REQ-APP-01: renders the three-column shell in Spanish', async () => {
  stubApi();
  renderShell('/', 'es');

  expect(screen.getByRole('navigation', { name: 'Explorador de notas' })).toBeInTheDocument();
  expect(screen.getByLabelText('Panel de conexiones')).toBeInTheDocument();
  expect(screen.getByLabelText('Panel de salud')).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByText('Demo')).toBeInTheDocument();
  });
});

it.each([
  ['/', 'Notes'],
  ['/grafo', 'Graph'],
  ['/tareas', 'Tasks'],
])('shows the cabinet at %s with %s as the current view', async (entry, name) => {
  stubApi();
  renderShell(entry);

  expect(await screen.findByTestId('explorer-note-demo.html')).toBeInTheDocument();
  expect(screen.getByTestId('shell-settings-trigger')).toBeInTheDocument();
  expect(screen.getByTestId('search-palette-trigger')).toBeInTheDocument();
  const views = screen.getByRole('navigation', { name: 'Main views' });
  const current = [...views.querySelectorAll('[aria-current="page"]')];
  expect(current.map((item) => item.textContent)).toEqual([name]);
});

it('opens a note from the cabinet while the graph is on screen', async () => {
  stubApi();
  renderShell('/grafo');

  await userEvent.click(await screen.findByTestId('explorer-note-demo.html'));

  expect(screen.getByTestId('address')).toHaveTextContent('/nota/01NOTE');
  expect(screen.getByRole('tab', { name: 'Demo' })).toHaveAttribute('aria-selected', 'true');
});

it('opens the cabinet as a panel and closes it with Escape or by choosing a note', async () => {
  stubApi();
  const user = userEvent.setup();
  renderShell('/');
  const note = await screen.findByTestId('explorer-note-demo.html');
  const opener = screen.getByRole('button', { name: 'Open cabinet' });
  expect(opener).toHaveAttribute('aria-expanded', 'false');

  await user.click(opener);
  expect(opener).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: 'Close cabinet' })).toHaveFocus();

  await user.keyboard('{Escape}');
  expect(opener).toHaveAttribute('aria-expanded', 'false');
  expect(opener).toHaveFocus();

  await user.click(opener);
  await user.click(note);
  expect(opener).toHaveAttribute('aria-expanded', 'false');
  expect(opener).toHaveFocus();
});
