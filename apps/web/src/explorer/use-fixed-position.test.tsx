// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFixedPositionStyle } from './use-fixed-position.ts';

function Menu({ x, y }: { readonly x: number; readonly y: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useFixedPositionStyle(ref, true, x, y);
  return <div ref={ref} data-testid="menu" />;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('keeps a menu opened near the edge inside the window', () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(160);
  render(<Menu x={window.innerWidth - 10} y={window.innerHeight - 10} />);

  const style = screen.getByTestId('menu').style;
  expect(style.getPropertyValue('--menu-left')).toBe(`${String(window.innerWidth - 208)}px`);
  expect(style.getPropertyValue('--menu-top')).toBe(`${String(window.innerHeight - 168)}px`);
});

it('leaves a menu that fits at the pointer', () => {
  render(<Menu x={40} y={60} />);

  const style = screen.getByTestId('menu').style;
  expect(style.getPropertyValue('--menu-left')).toBe('40px');
  expect(style.getPropertyValue('--menu-top')).toBe('60px');
});
