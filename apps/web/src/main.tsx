import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { bootstrapSessionToken } from './auth/session-token.ts';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/geist-mono/400.css';
import './styles/app.css';
import './styles/cabinet-tokens.css';
import './styles/cabinet.css';
import './styles/graph-cards.css';
import './styles/tasks-sheet.css';
import './styles/reading-view.css';

bootstrapSessionToken();

const root = document.getElementById('root');
if (root === null) {
  throw new Error('Missing #root element');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
