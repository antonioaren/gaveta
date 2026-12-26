// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GraphEdgeView, GraphNodeView } from '../api/types.ts';
import { clearSessionToken, setSessionToken } from '../auth/session-token.ts';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { NewNoteDialogContext } from '../new-note/new-note-dialog-context-state.ts';
import { TabProvider } from '../tabs/TabContext.tsx';
import { computeForceLayout } from './force-layout.ts';
import type { LayoutWorkerRequest, LayoutWorkerResponse } from './force-layout.worker.ts';
import { GlobalGraphView } from './GlobalGraphView.tsx';

vi.mock('../connections/connections-refresh.ts', () => ({
  subscribeVaultNoteLiveRefresh: () => {
    return () => {
      /* no live socket in unit tests */
    };
  },
}));

const navigateMock = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => navigateMock };
});

class InlineLayoutWorker {
  onmessage: ((event: MessageEvent<LayoutWorkerResponse>) => void) | null = null;
  onerror: (() => void) | null = null;
  private live = true;

  postMessage(request: LayoutWorkerRequest): void {
    const layout = computeForceLayout(request.nodes, request.edges, request);
    const positions = [...layout.entries()].map(([key, pos]) => ({ key, ...pos }));
    queueMicrotask(() => {
      if (this.live) {
        this.onmessage?.(new MessageEvent('message', { data: { id: request.id, positions } }));
      }
    });
  }

  terminate(): void {
    this.live = false;
  }
}

const ID = {
  map: '01M5HGV8800000000000000001',
  tasks: '01M5HGV8800000000000000002',
  roadmap: '01M5HGV8800000000000000003',
};

function node(partial: Partial<GraphNodeView> & { readonly title: string }): GraphNodeView {
  return { id: null, type: 'doc', tags: [], path: null, ghost: false, ...partial };
}

const NODES: GraphNodeView[] = [
  node({ id: ID.map, title: 'Project Map', path: 'project-map.html', tags: ['hub'] }),
  node({ id: ID.tasks, title: 'Sprint Tasks', path: 'sprint.html', type: 'todo' }),
  node({ id: ID.roadmap, title: 'Roadmap', path: 'roadmap.html', type: 'slides' }),
  node({ title: 'Not written yet', ghost: true }),
];
const EDGES: GraphEdgeView[] = [
  { from: 'project-map.html', to: 'sprint.html', rel: null },
  { from: 'sprint.html', to: 'project-map.html', rel: null },
];

function stubGraph(nodes: readonly GraphNodeView[], edges: readonly GraphEdgeView[]): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ ok: true, schemaVersion: 1, data: { nodes, edges } }),
      } as Response),
    ),
  );
}

const openNewNote = vi.fn();

function renderGraph(): void {
  renderWithI18n(
    <MemoryRouter>
      <TabProvider>
        <NewNoteDialogContext.Provider
          value={{ isOpen: false, draft: null, openNewNote, closeNewNote: vi.fn() }}
        >
          <GlobalGraphView />
        </NewNoteDialogContext.Provider>
      </TabProvider>
    </MemoryRouter>,
    { locale: 'en' },
  );
}

beforeEach(() => {
  navigateMock.mockReset();
  openNewNote.mockReset();
  setSessionToken('test-token');
  vi.stubGlobal('Worker', InlineLayoutWorker);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearSessionToken();
});

it('REQ-GRAPH-04: shows one card per note with title, type icon and link count', async () => {
  stubGraph(NODES, EDGES);
  renderGraph();
  const card = await screen.findByRole('button', { name: 'Project Map' });
  expect(card.querySelector('.graph-view__label')?.textContent).toBe('Project Map');
  expect(card.querySelector('.note-type-icon--doc')).not.toBeNull();
  expect(card.querySelector('.graph-view__count')?.textContent).toBe('1');
  expect(card).toHaveAttribute('aria-description', 'Links: 1');
  expect(screen.getByRole('group', { name: 'Vault global graph' })).toBeInTheDocument();
});

it('highlights the hovered or focused card, its neighbours and its links', async () => {
  stubGraph(NODES, EDGES);
  renderGraph();
  const map = await screen.findByRole('button', { name: 'Project Map' });
  const tasks = screen.getByRole('button', { name: 'Sprint Tasks' });
  const roadmap = screen.getByRole('button', { name: 'Roadmap' });

  await userEvent.hover(map);
  expect(map).toHaveClass('graph-view__node--active');
  expect(tasks).not.toHaveClass('graph-view__node--dim');
  expect(roadmap).toHaveClass('graph-view__node--dim');
  expect(document.querySelectorAll('.graph-view__edge--active').length).toBeGreaterThan(0);
  await userEvent.unhover(map);
  expect(map).not.toHaveClass('graph-view__node--active');

  fireEvent.focus(roadmap);
  expect(roadmap).toHaveClass('graph-view__node--active');
  expect(map).toHaveClass('graph-view__node--dim');
});

it('opens the note on click and on Enter', async () => {
  stubGraph(NODES, EDGES);
  renderGraph();
  await userEvent.click(await screen.findByRole('button', { name: 'Project Map' }));
  expect(navigateMock).toHaveBeenLastCalledWith(`/nota/${ID.map}`);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Roadmap' }), { key: 'Enter' });
  expect(navigateMock).toHaveBeenLastCalledWith(`/nota/${ID.roadmap}`);
});

it('offers create and copy for a ghost note, and closes that sheet', async () => {
  stubGraph(NODES, EDGES);
  renderGraph();
  await userEvent.click(await screen.findByRole('button', { name: 'Not written yet' }));
  expect(navigateMock).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Copy CLI command' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Create note' }));
  expect(openNewNote).toHaveBeenCalledWith({
    title: 'Not written yet',
    replaceTabRef: 'Not written yet',
  });
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('button', { name: 'Create note' })).toBeNull();
});

it('zooms with buttons and goes back to the whole graph', async () => {
  stubGraph(NODES, EDGES);
  renderGraph();
  await screen.findByRole('button', { name: 'Project Map' });
  const board = document.querySelector('.graph-view__svg > g');
  const initial = board?.getAttribute('transform');
  await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  expect(board?.getAttribute('transform')).not.toBe(initial);
  await userEvent.click(screen.getByRole('button', { name: 'Show the whole graph' }));
  expect(board?.getAttribute('transform')).toBe(initial);
});

it('REQ-GRAPH-04: over 80 notes draws markers and labels only the hovered one', async () => {
  const many = Array.from({ length: 81 }, (_, index) =>
    node({ title: `Note ${String(index)}`, path: `note-${String(index)}.html` }),
  );
  stubGraph(many, []);
  renderGraph();
  const first = await screen.findByRole('button', { name: 'Note 0' });
  expect(document.querySelectorAll('.graph-view__label')).toHaveLength(0);
  await userEvent.hover(first);
  await waitFor(() => {
    expect(document.querySelectorAll('.graph-view__label')).toHaveLength(1);
  });
  expect(document.querySelector('.graph-view__label')?.textContent).toBe('Note 0');
});
