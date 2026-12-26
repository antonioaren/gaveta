// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_READING_SETTINGS,
  readReadingSettings,
  writeReadingSettings,
} from './reading-settings.ts';

const KEY = 'gaveta.readingSettings';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reading settings', () => {
  it('starts at medium text, medium width and serif', () => {
    expect(readReadingSettings()).toEqual({ size: 'medium', width: 'medium', font: 'serif' });
  });

  it('reads back what was written', () => {
    const settings = { size: 'largest', width: 'narrow', font: 'sans' } as const;
    writeReadingSettings(settings);
    expect(readReadingSettings()).toEqual(settings);
  });

  it.each(['{', 'null', '7', '"large"', '[]', '{"size":"huge","width":1,"font":["sans"]}'])(
    'falls back to the defaults for stored value %s',
    (raw) => {
      localStorage.setItem(KEY, raw);
      expect(readReadingSettings()).toEqual(DEFAULT_READING_SETTINGS);
    },
  );

  it('keeps the valid fields and drops anything else', () => {
    localStorage.setItem(KEY, '{"size":"small","width":"30em","font":"sans","extra":"x"}');
    expect(readReadingSettings()).toEqual({ size: 'small', width: 'medium', font: 'sans' });
  });

  it('tolerates storage that throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readReadingSettings()).toEqual(DEFAULT_READING_SETTINGS);
    expect(() => {
      writeReadingSettings(DEFAULT_READING_SETTINGS);
    }).not.toThrow();
  });
});
