// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { renderWithI18n } from '../i18n/render-with-i18n.tsx';
import { TabBar } from './TabBar.tsx';
import { TabProvider } from './TabContext.tsx';
import { useTabs } from './useTabs.ts';

function Page() {
  const tabs = useTabs();
  const navigate = useNavigate();
  return (
    <>
      <TabBar />
      {['a', 'b'].map((ref) => (
        <button
          key={ref}
          type="button"
          onClick={() => {
            tabs.openTab(ref, `Note ${ref}`, `${ref}.html`, null);
          }}
        >
          open {ref}
        </button>
      ))}
      <button type="button" onClick={() => void navigate(-1)}>
        back
      </button>
      <button type="button" onClick={() => void navigate('/grafo')}>
        graph
      </button>
    </>
  );
}

function renderTabs() {
  renderWithI18n(
    <MemoryRouter>
      <TabProvider>
        <Routes>
          {['/', '/nota/:ref', '/grafo'].map((path) => (
            <Route key={path} path={path} element={<Page />} />
          ))}
        </Routes>
      </TabProvider>
    </MemoryRouter>,
    { locale: 'en' },
  );
}

afterEach(cleanup);

it('selects the tab of the note on screen, also after going back', async () => {
  const user = userEvent.setup();
  renderTabs();
  await user.click(screen.getByRole('button', { name: 'open a' }));
  await user.click(screen.getByRole('button', { name: 'open b' }));
  expect(screen.getByRole('tab', { name: 'Note b' })).toHaveAttribute('aria-selected', 'true');

  await user.click(screen.getByRole('button', { name: 'back' }));
  expect(screen.getByRole('tab', { name: 'Note a' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tab', { name: 'Note b' })).toHaveAttribute('aria-selected', 'false');

  await user.click(screen.getByRole('button', { name: 'graph' }));
  expect(screen.queryByRole('tab', { selected: true })).toBeNull();
});

it('closes a tab with an icon button named after the note', async () => {
  const user = userEvent.setup();
  renderTabs();
  await user.click(screen.getByRole('button', { name: 'open a' }));
  const close = screen.getByRole('button', { name: 'Close Note a' });
  expect(close).toHaveTextContent('');
  expect(close.querySelector('svg')).not.toBeNull();
  await user.click(close);
  expect(screen.queryByRole('tab')).toBeNull();
});
