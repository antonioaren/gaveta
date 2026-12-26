import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type FrameLocator, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import {
  ensureWebBuilt,
  GAVETA_BIN,
  newWebPage,
  parseJson,
  removeTempTree,
  REPO_ROOT,
  stopServeChildren,
} from './helpers.ts';

const children: ReturnType<typeof spawn>[] = [];
let browser: Browser;
let vault: string;
let page: Page;
let frame: FrameLocator;

async function startServe(): Promise<string> {
  const child = spawn(process.execPath, [GAVETA_BIN, 'serve', '--json', '--port', '0'], {
    cwd: vault,
    env: { ...process.env, GAVETA_VAULT: vault },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  let stdout = '';
  return await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
      if (stdout.includes('"schemaVersion"')) {
        resolve((parseJson(stdout) as { data: { url: string } }).data.url);
      }
    });
    child.on('error', reject);
  });
}

beforeAll(async () => {
  ensureWebBuilt();
  browser = await chromium.launch();
}, 180_000);

afterAll(async () => {
  await browser.close();
});

beforeEach(async () => {
  vault = mkdtempSync(join(tmpdir(), 'gaveta-reading-'));
  cpSync(join(REPO_ROOT, 'examples/demo-vault'), vault, { recursive: true });
  page = await newWebPage(browser);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(await startServe(), { waitUntil: 'networkidle' });
  await page.getByTestId('explorer-note-developer-handbook.html').click();
  frame = page.frameLocator('[data-testid="note-render-frame"]');
  await frame.locator('html[data-reading-size]').waitFor();
}, 60_000);

afterEach(async () => {
  await page.close();
  await stopServeChildren(children);
  removeTempTree(vault);
});

async function enterReading(): Promise<void> {
  await page.getByTestId('note-read-button').click();
  await page.getByTestId('reading-bar').waitFor();
}

const option = (group: string, name: string) =>
  page.getByRole('group', { name: group }).getByRole('button', { name, exact: true });

const fontSize = (): Promise<string> =>
  frame.locator('body').evaluate((body) => getComputedStyle(body).fontSize);

/** Text of the block at the top of the note's viewport, to tell where the reader is. */
const firstVisible = (): Promise<string | null> =>
  frame.locator('body').evaluate((body) => {
    const blocks = [...body.querySelectorAll('main p, main h2, main li, main tr')];
    return blocks.find((block) => block.getBoundingClientRect().bottom > 0)?.textContent ?? null;
  });

it('shows only the bar and the note, and keeps the reader in place both ways', async () => {
  await frame.locator('html').evaluate((html) => {
    (window as unknown as { __kept: boolean }).__kept = true;
    window.scrollTo(0, html.scrollHeight / 3);
  });
  const before = await firstVisible();
  await enterReading();

  expect(await page.getByTestId('explorer-note-developer-handbook.html').isVisible()).toBe(false);
  expect(await page.getByLabel('Panel de conexiones').isVisible()).toBe(false);
  expect(await page.getByTestId('search-palette-trigger').isVisible()).toBe(false);
  expect(await page.getByTestId('note-read-button').isVisible()).toBe(false);
  const box = await page.getByTestId('note-render-frame').boundingBox();
  const bar = await page.getByTestId('reading-bar').boundingBox();
  expect(box?.width).toBe(1440);
  expect(box?.y).toBe(bar?.height);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBe(900);
  expect(await firstVisible()).toBe(before);

  const stops: string[] = [];
  await page.getByTestId('reading-open-cabinet').focus();
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const active = document.activeElement ?? document.body;
      return active.closest('[data-testid="reading-bar"]') === null ? active.tagName : 'bar';
    });
    if (stop === 'IFRAME') {
      break;
    }
    stops.push(stop);
  }
  expect([...new Set(stops)]).toEqual(['bar']);

  await page.getByTestId('reading-open-cabinet').click();
  await page.getByTestId('explorer-note-developer-handbook.html').waitFor();
  expect(await firstVisible()).toBe(before);
  expect(
    await frame
      .locator('html')
      .evaluate(() => (window as unknown as { __kept?: boolean }).__kept ?? false),
  ).toBe(true);
});

it('applies and remembers the settings, also in the normal layout', async () => {
  expect(await fontSize()).toBe('19px');
  await enterReading();
  await option('Texto', 'Muy grande').click();
  await option('Ancho', 'Ancho').click();
  await option('Letra', 'Sans').click();
  await option('Papel', 'Oscuro').click();
  await frame.locator('html[data-reading-size="largest"][data-theme="dark"]').waitFor();
  expect(await fontSize()).toBe('23px');

  const layout = await frame.locator('.gaveta-render__main').evaluate((main) => {
    const toc = document.querySelector('.gaveta-render__toc');
    return {
      em: main.clientWidth / Number.parseFloat(getComputedStyle(main).fontSize),
      beside:
        toc !== null && toc.getBoundingClientRect().left >= main.getBoundingClientRect().right,
    };
  });
  expect(layout.em).toBeCloseTo(33, 0);
  expect(layout.beside).toBe(true);

  await page.keyboard.press('Escape');
  await page.getByTestId('note-read-button').waitFor();
  expect(await fontSize()).toBe('23px');

  await page.reload({ waitUntil: 'networkidle' });
  await frame.locator('html[data-reading-size="largest"]').waitFor();
  expect(await fontSize()).toBe('23px');
});

it('keeps the reader in place when the text size changes', async () => {
  await enterReading();
  await frame.locator('html').evaluate((html) => {
    window.scrollTo(0, html.scrollHeight / 2);
  });
  const before = await firstVisible();
  await option('Texto', 'Muy grande').click();
  await frame.locator('html[data-reading-size="largest"]').waitFor();
  expect(await firstVisible()).toBe(before);
});

it('stays in reading mode through note links and leaves with Escape from inside the note', async () => {
  await enterReading();
  await frame.locator('a[data-g-to="01M5SXTHFDB1PS483WNE3NGBB5"]').first().click();
  await page.waitForURL(/01M5SXTHFDB1PS483WNE3NGBB5/);
  await frame.locator('html[data-reading-size]').waitFor();
  expect(await page.getByTestId('reading-bar').isVisible()).toBe(true);

  await frame.locator('h1').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('note-read-button').waitFor();
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid')))
    .toBe('note-read-button');
});

it('REQ-SEC-01: the note ignores reading messages with values outside the fixed list', async () => {
  const attributes = (): Promise<(string | null)[]> =>
    frame
      .locator('html')
      .evaluate((html) =>
        ['size', 'width', 'font']
          .map((name) => html.getAttribute(`data-reading-${name}`))
          .concat(html.getAttribute('style')),
      );
  const before = await attributes();
  await page.evaluate(() => {
    const target = document.querySelector('iframe')?.contentWindow;
    const good = { type: 'gaveta:reading', size: 'large', width: 'wide', font: 'sans' };
    for (const bad of [
      { size: 'huge' },
      { size: ['large'] },
      { width: '100vw;background:url(//evil)' },
      { font: "sans'] *{}" },
      { font: undefined },
    ]) {
      target?.postMessage({ ...good, ...bad }, '*');
    }
    target?.postMessage({ type: 'gaveta:theme', theme: 'dark' }, '*');
  });
  // Messages arrive in order, so the theme change proves the bad ones were handled.
  await frame.locator('html[data-theme="dark"]').waitFor();
  expect(await attributes()).toEqual(before);
});

it('fits a phone without sideways scroll and keeps the controls one tap away', async () => {
  await enterReading();
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = (): Promise<number> =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);
  expect((await page.getByTestId('reading-bar').boundingBox())?.height).toBeLessThanOrEqual(72);
  const column = await frame.locator('body').evaluate(() => {
    const main = document.querySelector('.gaveta-render__main');
    return (main?.clientWidth ?? 0) / window.innerWidth;
  });
  expect(column).toBeGreaterThan(0.9);
  await page.getByTestId('reading-options-toggle').click();
  await option('Texto', 'Grande').click();
  await frame.locator('html[data-reading-size="large"]').waitFor();
  expect(await overflow()).toBeLessThanOrEqual(0);
});

it('shows the visual editor in the reading style', async () => {
  await enterReading();
  await option('Texto', 'Grande').click();
  await page.getByTestId('reading-open-cabinet').click();
  await page.getByTestId('note-edit-button').click();
  const surface = page.getByTestId('visual-editor-surface');
  await surface.waitFor();
  const style = await surface.evaluate((node) => {
    const { fontFamily, fontSize: size, maxWidth } = getComputedStyle(node);
    return { fontFamily, size, em: Number.parseFloat(maxWidth) / Number.parseFloat(size) };
  });
  expect(style.fontFamily).toContain('Charter');
  expect(style.size).toBe('21px');
  expect(style.em).toBeCloseTo(30.5, 1);
});
