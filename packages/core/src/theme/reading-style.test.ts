import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME_CSS } from './theme.ts';

/**
 * Reading comfort rules for notes (T3.23). Notes are read for long stretches, so
 * these guard the line length, text size, and contrast that keep eyes rested.
 */

function ruleBody(selector: string): string {
  const start = DEFAULT_THEME_CSS.indexOf(`\n${selector} {`);
  if (start === -1) {
    throw new Error(`no top-level rule for ${selector}`);
  }
  const open = DEFAULT_THEME_CSS.indexOf('{', start);
  return DEFAULT_THEME_CSS.slice(open + 1, DEFAULT_THEME_CSS.indexOf('}', open));
}

function token(block: string, name: string): string {
  const value = block
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}:`));
  if (value === undefined) {
    throw new Error(`${name} is not declared`);
  }
  return value.slice(name.length + 1).trim();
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

const SCHEMES = ["html[data-theme='light']", "html[data-theme='dark']"] as const;
const CALLOUT_KINDS = ['info', 'warn', 'tip', 'note', 'danger', 'success'] as const;

describe('reading style', () => {
  it('sets body text at 19px with open leading', () => {
    const root = ruleBody(':root');
    expect(token(root, '--font-size-base')).toBe('1.1875rem');
    expect(token(root, '--line-height-base')).toBe('1.7');
  });

  it('sizes the text column in em so the line length follows the text size', () => {
    expect(token(ruleBody(':root'), '--measure')).toBe('30.5em');
  });

  it('sets notes in a serif reading stack with fonts already on the system', () => {
    expect(token(ruleBody(':root'), '--font-reading')).toBe(
      "Charter, 'Bitstream Charter', 'Charis SIL', Cambria, Georgia, serif",
    );
    expect(token(ruleBody('body'), 'font-family')).toBe('var(--font-reading)');
  });

  it('puts notes on the paper surface, not on the desk colour behind it', () => {
    expect(token(ruleBody('body'), 'background')).toBe('var(--color-surface-elevated)');
    expect(token(ruleBody('html'), 'background')).toBe('var(--color-surface-elevated)');
  });

  it.each(SCHEMES)('keeps text clear but never pure black on white in %s', (selector) => {
    const scheme = ruleBody(selector);
    const paper = token(scheme, '--color-surface-elevated');
    const text = token(scheme, '--color-text');
    for (const value of [paper, text, token(scheme, '--color-bg')]) {
      expect(['#000000', '#ffffff']).not.toContain(value);
    }
    expect(contrast(text, paper)).toBeGreaterThanOrEqual(7);
    expect(contrast(text, paper)).toBeLessThanOrEqual(14);
  });

  it.each(SCHEMES)('keeps callout tints close to the paper in %s', (selector) => {
    const scheme = ruleBody(selector);
    const paper = token(scheme, '--color-surface-elevated');
    for (const kind of CALLOUT_KINDS) {
      expect(contrast(token(scheme, `--color-${kind}-bg`), paper), kind).toBeLessThan(1.3);
    }
  });

  it('marks callouts with a full tint and a label instead of a side bar', () => {
    for (const selector of [
      'aside.callout',
      ...CALLOUT_KINDS.filter((kind) => kind !== 'warn').map(
        (kind) => `aside.callout[data-kind='${kind}']`,
      ),
    ]) {
      expect(ruleBody(selector)).not.toContain('border-inline-start');
    }
  });

  it('keeps links at the weight of the text around them', () => {
    expect(DEFAULT_THEME_CSS).not.toContain('a[data-g-to]:not([data-g-pending]) {');
    expect(token(ruleBody('a'), 'text-underline-offset')).toBe('4px');
    expect(token(ruleBody('a'), 'text-decoration-thickness')).toBe('1px');
  });

  it('casts dark shadows from the desk colour so sheets never glow', () => {
    const dark = ruleBody("html[data-theme='dark']");
    for (const name of ['xs', 'sm', 'md', 'lg', 'slide']) {
      expect(token(dark, `--shadow-${name}`), name).toContain('var(--color-bg)');
    }
  });

  it('offers four text sizes that leave presented slides alone', () => {
    const sizes = [
      ['small', '1.0625rem'],
      ['large', '1.3125rem'],
      ['largest', '1.4375rem'],
    ] as const;
    for (const [name, value] of sizes) {
      const rule = ruleBody(`html[data-reading-size='${name}']:not(.gaveta-presenting)`);
      expect(token(rule, '--font-size-base')).toBe(value);
    }
  });

  it('offers three column widths for each typeface', () => {
    const sans = "html[data-reading-font='sans']";
    expect(token(ruleBody(sans), '--font-reading')).toBe('var(--font-sans)');
    for (const [selector, value] of [
      ["html[data-reading-width='narrow']", '26em'],
      ["html[data-reading-width='wide']", '33em'],
      [sans, '28.5em'],
      [`${sans}[data-reading-width='narrow']`, '24.5em'],
      [`${sans}[data-reading-width='wide']`, '33em'],
    ] as const) {
      expect(token(ruleBody(selector), '--measure'), selector).toBe(value);
    }
  });

  it('adds no rule for the default choices, so they are the plain theme', () => {
    expect(DEFAULT_THEME_CSS).not.toMatch(/data-reading-(?:size|width)='medium'/);
    expect(DEFAULT_THEME_CSS).not.toContain("data-reading-font='serif'");
  });

  it('does not nest :has() inside :has(), which browsers discard', () => {
    const nestedHas = /:has\([^)]*:has\(/;
    expect(DEFAULT_THEME_CSS.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(nestedHas);
  });
});
