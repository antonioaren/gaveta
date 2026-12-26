import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { ensureWebBuilt, GAVETA_BIN, parseJson, type JsonEnvelope, newWebPage } from './helpers.ts';

const REPO_ROOT = join(import.meta.dirname, '..');
const DEMO_VAULT = join(REPO_ROOT, 'examples/demo-vault');
const HANDBOOK = 'explorer-note-developer-handbook.html';

const children: ReturnType<typeof spawn>[] = [];
let browser: Browser;

beforeAll(async () => {
  ensureWebBuilt();
  browser = await chromium.launch();
}, 180_000);

afterAll(async () => {
  await browser.close();
});

afterEach(() => {
  for (const child of children.splice(0)) {
    child.kill('SIGTERM');
  }
});

function startServe(vault: string): Promise<{
  json: JsonEnvelope<{ port: number; token: string; url: string }>;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [GAVETA_BIN, 'serve', '--json', '--port', '0'], {
      cwd: vault,
      env: { ...process.env, GAVETA_VAULT: vault },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    let stdout = '';
    let settled = false;
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
      if (!settled && stdout.includes('"schemaVersion"')) {
        settled = true;
        try {
          resolve({ json: parseJson(stdout) });
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      if (text.length > 0 && !settled) {
        reject(new Error(text));
      }
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (!settled && code !== 0) {
        reject(new Error(`serve exited with ${String(code)}`));
      }
    });
  });
}

async function withDemoPage(
  width: number,
  run: (page: Page, url: string) => Promise<void>,
): Promise<void> {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-e2e-cabinet-'));
  const vault = join(parent, 'vault');
  cpSync(DEMO_VAULT, vault, { recursive: true });
  try {
    const { url } = (await startServe(vault)).json.data;
    const page = await newWebPage(browser);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(url, { waitUntil: 'networkidle' });
    await run(page, url);
    await page.close();
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

it.each([1440, 900])(
  'keeps the cabinet beside every view at %ipx',
  async (width) => {
    await withDemoPage(width, async (page) => {
      for (const view of ['Grafo', 'Tareas', 'Notas']) {
        await page
          .getByRole('navigation', { name: 'Vistas principales' })
          .getByRole('button', { name: view })
          .click();
        await page.getByTestId(HANDBOOK).waitFor({ state: 'visible' });
        expect(await sidewaysOverflow(page), view).toBeLessThanOrEqual(0);
      }

      await page.getByTestId('shell-settings-trigger').click();
      const menu = await page.getByRole('menu').boundingBox();
      expect(menu?.x).toBeGreaterThanOrEqual(0);
      expect((menu?.x ?? 0) + (menu?.width ?? 0)).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
      await page.getByRole('menu').waitFor({ state: 'detached' });

      await page.getByTestId(HANDBOOK).click();
      await page.getByTestId('note-render-frame').waitFor({ state: 'visible' });
      expect(await page.getByTestId(HANDBOOK).getAttribute('aria-current')).toBe('page');
      expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    });
  },
  120_000,
);

it('turns the cabinet into a panel on a phone', async () => {
  await withDemoPage(390, async (page) => {
    const note = page.getByTestId(HANDBOOK);
    const opener = page.getByRole('button', { name: 'Abrir archivador' });
    await opener.waitFor({ state: 'visible' });
    expect(await note.isVisible()).toBe(false);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);

    await opener.click();
    await note.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await note.waitFor({ state: 'hidden' });

    await opener.click();
    await note.click();
    await note.waitFor({ state: 'hidden' });
    await page.getByTestId('note-render-frame').waitFor({ state: 'visible' });
    expect(await opener.evaluate((node) => node === document.activeElement)).toBe(true);

    await page.getByTestId('note-actions-menu-trigger').click();
    const menu = await page.getByRole('menu').boundingBox();
    expect(menu?.x).toBeGreaterThanOrEqual(0);
    expect((menu?.x ?? 0) + (menu?.width ?? 0)).toBeLessThanOrEqual(390);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  });
}, 120_000);
