// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInThisContext } from 'node:vm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const root = document.documentElement;

function send(data: unknown): void {
  window.dispatchEvent(new MessageEvent('message', { data }));
}

function readingAttributes(): Record<string, string | null> {
  return {
    size: root.getAttribute('data-reading-size'),
    width: root.getAttribute('data-reading-width'),
    font: root.getAttribute('data-reading-font'),
  };
}

const NONE = { size: null, width: null, font: null };
const VALID = { type: 'gaveta:reading', size: 'large', width: 'wide', font: 'sans' };

beforeAll(() => {
  window.scrollBy = vi.fn();
  runInThisContext(
    readFileSync(
      join(import.meta.dirname, '../../../../packages/server/assets/render-bridge.js'),
      'utf8',
    ),
  );
});

beforeEach(() => {
  for (const name of root.getAttributeNames()) {
    root.removeAttribute(name);
  }
});

describe('gaveta:reading', () => {
  it('sets the three attributes for known values', () => {
    send(VALID);
    expect(readingAttributes()).toEqual({ size: 'large', width: 'wide', font: 'sans' });
  });

  it.each([
    ['an unknown size', { ...VALID, size: 'huge' }],
    ['a CSS value', { ...VALID, width: '100vw; background: url(//evil)' }],
    ['a selector breakout', { ...VALID, font: "sans'] *{}" }],
    ['a value of another field', { ...VALID, size: 'wide' }],
    ['different case', { ...VALID, size: 'Large' }],
    ['padding', { ...VALID, size: ' large ' }],
    ['an array that prints like a value', { ...VALID, size: ['large'] }],
    ['an inherited property name', { ...VALID, size: 'constructor' }],
    ['a prototype key', { ...VALID, font: '__proto__' }],
    ['a number', { ...VALID, width: 1 }],
    ['a missing field', { type: 'gaveta:reading', size: 'large', width: 'wide' }],
    ['another type', { ...VALID, type: 'gaveta:read' }],
    ['a string payload', 'gaveta:reading'],
    ['null', null],
  ])('ignores the whole message for %s', (_name, data) => {
    send(data);
    expect(readingAttributes()).toEqual(NONE);
    expect(root.getAttribute('style')).toBeNull();
  });

  it('keeps the last good settings when a bad message follows', () => {
    send(VALID);
    send({ ...VALID, size: 'small', font: 'comic' });
    expect(readingAttributes()).toEqual({ size: 'large', width: 'wide', font: 'sans' });
  });
});

describe('gaveta:escape', () => {
  function pressed(key: string): unknown[] {
    const postMessage = vi.fn();
    const parent = vi
      .spyOn(window, 'parent', 'get')
      .mockReturnValue({ postMessage } as unknown as Window);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    parent.mockRestore();
    return postMessage.mock.calls;
  }

  it('tells the shell about Escape and no other key', () => {
    expect(pressed('Escape')).toEqual([[{ type: 'gaveta:escape' }, '*']]);
    expect(pressed('a')).toEqual([]);
  });

  it('leaves Escape to the slides while they are presenting', () => {
    root.classList.add('gaveta-presenting');
    expect(pressed('Escape')).toEqual([]);
  });
});

describe('gaveta:navigate', () => {
  function clicked(attributes: string): { readonly sent: unknown[]; readonly followed: boolean } {
    document.body.innerHTML = `<a ${attributes}>link</a>`;
    const postMessage = vi.fn();
    const parent = vi
      .spyOn(window, 'parent', 'get')
      .mockReturnValue({ postMessage } as unknown as Window);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.querySelector('a')?.dispatchEvent(click);
    parent.mockRestore();
    return { sent: postMessage.mock.calls, followed: !click.defaultPrevented };
  }

  const toNote = [[{ type: 'gaveta:navigate', ref: '01NOTE' }, '*']];

  it('opens a note link through the shell, whatever file its href names', () => {
    for (const href of ['', 'href="#"', 'href="other.html"', 'href="../a/other.html#part"']) {
      expect(clicked(`data-g-to="01NOTE" ${href}`), href).toEqual({
        sent: toNote,
        followed: false,
      });
    }
  });

  it('leaves links that are not to notes alone', () => {
    for (const link of ['href="#part"', 'data-g-to="01NOTE" href="https://example.com/"']) {
      expect(clicked(link), link).toEqual({ sent: [], followed: true });
    }
  });
});
