import { useLocation } from 'react-router-dom';

export type ShellView = 'notes' | 'graph' | 'tasks';

export function useShellView(): ShellView {
  const { pathname } = useLocation();
  if (pathname === '/grafo') {
    return 'graph';
  }
  return pathname === '/tareas' ? 'tasks' : 'notes';
}
