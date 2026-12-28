import { useEffect, useEffectEvent, type RefObject } from 'react';

/** Closes on Escape or an outside press, and moves focus into the menu and back. */
export function useContextMenu(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
): void {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!open) {
      return;
    }
    const cameFrom = document.activeElement;
    ref.current?.querySelector('button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      event.preventDefault();
      if (cameFrom instanceof HTMLElement) {
        cameFrom.focus();
      }
      close();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && ref.current?.contains(event.target) === true) {
        return;
      }
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, ref]);
}
