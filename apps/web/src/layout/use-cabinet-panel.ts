import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import { useLocation } from 'react-router-dom';

export const CABINET_ID = 'shell-cabinet';
export const CABINET_OPENER_ID = 'shell-cabinet-opener';
export const CABINET_CLOSE_ID = 'shell-cabinet-close';

/** Same width as the narrow breakpoint in `cabinet.css`. */
const BESIDE_QUERY = '(min-width: 48.01rem)';

export interface CabinetPanel {
  readonly open: boolean;
  readonly show: () => void;
  readonly close: () => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/** Narrow windows only: the cabinet opens over the page and closes on any navigation. */
export function useCabinetPanel(): CabinetPanel {
  const { key } = useLocation();
  const [state, setState] = useState({ key, open: false });
  if (state.key !== key) {
    setState({ key, open: false });
  }
  const open = state.open && state.key === key;

  const show = useCallback(() => {
    setState((current) => ({ ...current, open: true }));
  }, []);
  const close = useCallback(() => {
    setState((current) => ({ ...current, open: false }));
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    document.getElementById(CABINET_CLOSE_ID)?.focus();
    return () => {
      const focused = document.activeElement;
      if (
        focused === document.body ||
        document.getElementById(CABINET_ID)?.contains(focused) === true
      ) {
        document.getElementById(CABINET_OPENER_ID)?.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window.matchMedia !== 'function') {
      return;
    }
    const beside = window.matchMedia(BESIDE_QUERY);
    beside.addEventListener('change', close);
    return () => {
      beside.removeEventListener('change', close);
    };
  }, [close, open]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const fromPortal = !event.currentTarget.contains(event.target as Node);
      if (event.key === 'Escape' && !event.defaultPrevented && !fromPortal) {
        close();
      }
    },
    [close],
  );

  return { open, show, close, onKeyDown };
}
