import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const cabinet = readFileSync(join(import.meta.dirname, 'cabinet-tokens.css'), 'utf8');

function schemeTokens(selector: string): Map<string, string> {
  const start = cabinet.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`no ${selector} block`);
  }
  const body = cabinet.slice(cabinet.indexOf('{', start) + 1, cabinet.indexOf('}', start));
  return new Map(
    [...body.matchAll(/(--shell-[a-z-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [
      m[1] ?? '',
      m[2] ?? '',
    ]),
  );
}

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const srgb = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const values = [luminance(first), luminance(second)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

const LIGHT = schemeTokens(':root');
const DARK = schemeTokens("html[data-theme='dark']");
const TYPES = ['doc', 'slides', 'todo', 'dashboard', 'design', 'artifact'] as const;

describe('cabinet palette', () => {
  it('defines the same tokens in light and dark', () => {
    expect([...DARK.keys()].sort()).toEqual([...LIGHT.keys()].sort());
    expect(LIGHT.get('--shell-cabinet')).toBe('#0f4a4d');
    expect(LIGHT.get('--shell-here')).toBe('#f4c95d');
  });

  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ] as const)('keeps cabinet text readable in %s', (_scheme, tokens) => {
    const value = (name: string): string => {
      const hex = tokens.get(name);
      if (hex === undefined) {
        throw new Error(`${name} missing`);
      }
      return hex;
    };
    for (const surface of ['--shell-cabinet', '--shell-drawer']) {
      expect(contrast(value('--shell-cabinet-text'), value(surface))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(value('--shell-cabinet-muted'), value(surface))).toBeGreaterThanOrEqual(4.5);
      for (const type of TYPES) {
        expect(
          contrast(value(`--shell-type-${type}`), value(surface)),
          type,
        ).toBeGreaterThanOrEqual(3);
      }
    }
    expect(contrast(value('--shell-here-text'), value('--shell-here'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(value('--shell-label-text'), value('--shell-label'))).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});
