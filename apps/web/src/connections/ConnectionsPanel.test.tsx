// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearSessionToken, setSessionToken } from '../auth/session-token.ts';
import { TabProvider } from '../tabs/TabContext.tsx';
import { ConnectionsPanel } from './ConnectionsPanel.tsx';

const DESTINO_ID = '01M5HGV8800000000000000002';

beforeEach(() => {
  clearSessionToken();
  setSessionToken('panel-token');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearSessionToken();
});

function stubConnectionsApi(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input) => {
      const path =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (path.includes('/api/links')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ok: true,
              schemaVersion: 1,
              data: { ref: DESTINO_ID, links: [] },
            }),
        } as Response);
      }
      if (path.includes('/api/backlinks')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ok: true,
              schemaVersion: 1,
              data: {
                ref: DESTINO_ID,
                backlinks: [
                  {
                    sourcePath: 'formas-de-enlace.html',
                    sourceId: '01M5HGV8800000000000000003',
                    sourceTitle: 'Formas de enlace',
                    rel: 'related',
                    text: 'Destino enlace',
                    section: null,
                    context: 'Atajo a <em>Destino</em> <script>x</script>',
                  },
                ],
              },
            }),
        } as Response);
      }
      if (path.includes('/api/mentions')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ok: true,
              schemaVersion: 1,
              data: { ref: DESTINO_ID, mentions: [] },
            }),
        } as Response);
      }
      if (path.includes('/api/graph')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              ok: true,
              schemaVersion: 1,
              data: {
                ref: DESTINO_ID,
                depth: 1,
                type: null,
                tag: null,
                rel: null,
                folder: null,
                nodes: [
                  {
                    id: '01M5HGV8800000000000000003',
                    title: 'Formas de enlace',
                    type: 'slides',
                    tags: [],
                    path: 'formas-de-enlace.html',
                    ghost: false,
                  },
                ],
                edges: [],
              },
            }),
        } as Response);
      }
      return Promise.reject(new Error(`unexpected fetch ${path}`));
    }),
  );
}

function renderPanel(): void {
  renderWithI18n(
    <MemoryRouter initialEntries={[`/nota/${DESTINO_ID}`]}>
      <TabProvider>
        <Routes>
          <Route path="/nota/:ref" element={<ConnectionsPanel />} />
        </Routes>
      </TabProvider>
    </MemoryRouter>,
    { locale: 'es' },
  );
}

it('renders backlink context as plain text without HTML', async () => {
  stubConnectionsApi();
  renderPanel();

  await waitFor(() => {
    expect(screen.getByText('Atajo a Destino')).toBeInTheDocument();
  });
  expect(screen.queryByRole('emphasis')).not.toBeInTheDocument();
});

it('lists the graph, backlinks, outgoing links and mentions in that order, with counts', async () => {
  stubConnectionsApi();
  renderPanel();

  const backlinks = await screen.findByRole('heading', { name: /^Backlinks/ });
  expect(
    screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
  ).toEqual(['Grafo local', 'Backlinks1', 'Salientes0', 'Menciones0']);
  expect(backlinks.closest('summary')).toHaveAttribute('id', 'connections-backlinks');
});

it('shows the type icon of a linked note', async () => {
  stubConnectionsApi();
  renderPanel();

  const row = (await screen.findByText('Atajo a Destino')).closest('li');
  expect(row?.querySelector('.note-type-icon--slides')).not.toBeNull();
});
