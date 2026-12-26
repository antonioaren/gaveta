import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const REPO_ROOT = join(import.meta.dirname, '..');
const SHOWCASE_HTML = join(REPO_ROOT, 'fixtures', 'showcase', 'vitrina-doc.html');
const SCREENSHOT_DIR = join(REPO_ROOT, 'test-results', 'theme-showcase');

async function openNote(page: Page, colorScheme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme });
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.goto(pathToFileURL(SHOWCASE_HTML).href, { waitUntil: 'load' });
  expect(errors).toEqual([]);
}

async function setReading(page: Page, size: string, width: string, font: string): Promise<void> {
  await page.evaluate(
    (values) => {
      const { dataset } = document.documentElement;
      dataset.readingSize = values.size;
      dataset.readingWidth = values.width;
      dataset.readingFont = values.font;
    },
    { size, width, font },
  );
}

/** Characters on the longest line of a plain paragraph, and sideways overflow of the page. */
async function measureLines(page: Page): Promise<{ longest: number; overflow: number }> {
  return await page.evaluate(() => {
    const probe = document.createElement('p');
    probe.textContent = 'Notes stay readable when lines are short and evenly spaced. '.repeat(20);
    document.querySelector('article')?.append(probe);
    const text = probe.firstChild;
    if (text === null) {
      throw new Error('probe has no text');
    }
    const range = document.createRange();
    const counts = new Map<number, number>();
    for (let index = 0; index < probe.textContent.length; index += 1) {
      range.setStart(text, index);
      range.setEnd(text, index + 1);
      const { top, width: glyph } = range.getBoundingClientRect();
      if (glyph > 0) {
        counts.set(Math.round(top), (counts.get(Math.round(top)) ?? 0) + 1);
      }
    }
    probe.remove();
    return {
      longest: Math.max(...counts.values()),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

describe('theme showcase (file://)', () => {
  let browser: Browser;

  beforeAll(async () => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
    browser = await chromium.launch();
  }, 120_000);

  afterAll(async () => {
    await browser.close();
  });

  it('applies light tokens and styles key components', async () => {
    const page = await browser.newPage();
    await openNote(page, 'light');

    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe('rgb(248, 250, 248)');

    const callout = await page.locator('aside.callout[data-kind="info"]').evaluate((node) => ({
      background: getComputedStyle(node).backgroundColor,
      sideBar: getComputedStyle(node).borderInlineStartWidth,
    }));
    expect(callout).toEqual({ background: 'rgb(230, 240, 243)', sideBar: '0px' });

    const pendingColor = await page
      .locator('a[data-g-pending]')
      .evaluate((node) => getComputedStyle(node).color);
    expect(pendingColor).toBe('rgb(154, 63, 18)');

    await page.screenshot({ path: join(SCREENSHOT_DIR, 'vitrina-light.png'), fullPage: true });
    await page.close();
  });

  it('applies dark tokens via prefers-color-scheme', async () => {
    const page = await browser.newPage();
    await openNote(page, 'dark');

    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe('rgb(26, 35, 34)');

    const linkColor = await page
      .locator('a[data-g-to]')
      .evaluate((node) => getComputedStyle(node).color);
    expect(linkColor).toBe('rgb(140, 197, 200)');

    await page.screenshot({ path: join(SCREENSHOT_DIR, 'vitrina-dark.png'), fullPage: true });
    await page.close();
  });

  it('navigates to a linked note under file:// (REQ-VAULT-05)', async () => {
    const page = await browser.newPage();
    await openNote(page, 'light');

    const linkColor = await page
      .locator('a[data-g-to]')
      .first()
      .evaluate((node) => getComputedStyle(node).color);
    expect(linkColor).not.toBe('');

    await page.locator('a[data-g-to][href="vitrina-slides.html"]').click();
    await page.waitForURL(/vitrina-slides\.html$/);
    expect(await page.locator('h1').textContent()).toContain('Tema en presentación');
    await page.close();
  });

  it('honors html data-theme override over system preference', async () => {
    const page = await browser.newPage();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(pathToFileURL(SHOWCASE_HTML).href, { waitUntil: 'load' });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
    });
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe('rgb(26, 35, 34)');
    await page.close();
  });

  it.each([1440, 1024, 390])('keeps lines within 80 characters at %ipx wide', async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await openNote(page, 'light');
    const layout = await measureLines(page);
    expect(layout.longest).toBeLessThanOrEqual(80);
    expect(layout.longest).toBeGreaterThanOrEqual(width < 600 ? 30 : 55);
    expect(layout.overflow).toBeLessThanOrEqual(0);
    await page.close();
  });

  it.each([1440, 1024, 390])(
    'keeps lines within 80 characters for every reading setting at %ipx wide',
    async (width) => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await openNote(page, 'light');
      const failures: string[] = [];
      for (const size of ['small', 'medium', 'large', 'largest']) {
        for (const measure of ['narrow', 'medium', 'wide']) {
          for (const font of ['serif', 'sans']) {
            await setReading(page, size, measure, font);
            const { longest, overflow } = await measureLines(page);
            if (longest > 80 || longest < (width < 600 ? 20 : 45) || overflow > 0) {
              failures.push(`${size} ${measure} ${font}: ${String(longest)}, ${String(overflow)}`);
            }
          }
        }
      }
      expect(failures).toEqual([]);
      await page.close();
    },
  );

  it.each([1440, 390])('draws the default settings like a bare note at %ipx', async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await openNote(page, 'light');
    const look = (): Promise<unknown> =>
      page.evaluate(() => {
        const { fontSize, fontFamily, lineHeight, width: column } = getComputedStyle(document.body);
        return { fontSize, fontFamily, lineHeight, column };
      });
    const bare = await look();
    await setReading(page, 'medium', 'medium', 'serif');
    expect(await look()).toEqual(bare);
    await page.close();
  });

  it.each([
    [1440, ['17px', '19px', '21px', '23px']],
    [390, ['16px', '17px', '19px', '21px']],
  ] as const)('steps through four text sizes at %ipx', async (width, expected) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await openNote(page, 'light');
    const sizes: string[] = [];
    for (const size of ['small', 'medium', 'large', 'largest']) {
      await setReading(page, size, 'medium', 'serif');
      sizes.push(await page.evaluate(() => getComputedStyle(document.body).fontSize));
    }
    expect(sizes).toEqual(expected);
    await page.close();
  });

  it.each(['slides', 'dashboard', 'design', 'artifact'])(
    'keeps the %s layout under any reading setting',
    async (type) => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const file = join(REPO_ROOT, 'fixtures', 'showcase', 'vitrina-slides.html');
      await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
      await page.evaluate((noteType) => {
        document.querySelector('meta[name="gaveta:type"]')?.setAttribute('content', noteType);
      }, type);
      const width = (): Promise<number> => page.evaluate(() => document.body.clientWidth);
      const bare = await width();
      for (const [size, measure, font] of [
        ['small', 'narrow', 'sans'],
        ['largest', 'wide', 'serif'],
      ] as const) {
        await setReading(page, size, measure, font);
        expect(await width()).toBe(bare);
        expect((await measureLines(page)).overflow).toBeLessThanOrEqual(0);
      }
      await page.evaluate(() => {
        document.documentElement.classList.add('gaveta-presenting');
      });
      expect(
        await page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--font-size-base').trim(),
        ),
      ).toBe('1.1875rem');
      await page.close();
    },
  );
});
