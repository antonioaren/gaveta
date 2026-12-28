import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { ensureWebBuilt, GAVETA_BIN, parseJson, type JsonEnvelope, newWebPage } from './helpers.ts';

const REPO_ROOT = join(import.meta.dirname, '..');
const BACKLINKS = join(REPO_ROOT, 'fixtures/vaults/backlinks');
const DEMO = join(REPO_ROOT, 'examples/demo-vault');
const ENLACE_01_ID = '01M5HGV8800000000000000004';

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

it('REQ-GRAPH-04: global graph filters and opens a note by ULID', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-e2e-web-graph-'));
  const vault = join(parent, 'vault');
  cpSync(BACKLINKS, vault, { recursive: true });
  try {
    const started = await startServe(vault);
    expect(started.json.ok).toBe(true);
    const { url } = started.json.data;

    const page = await newWebPage(browser);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.goto(new URL('/grafo', url).toString(), { waitUntil: 'networkidle' });

    await page.getByRole('heading', { name: 'Grafo global' }).waitFor({ state: 'visible' });
    await page.getByText(/\d+ nodos ·/).waitFor({ state: 'visible' });
    const carpeta = page.getByRole('main').getByLabel('Carpeta');
    await carpeta.locator('option[value="enlaces"]').waitFor({ state: 'attached' });
    await carpeta.selectOption('enlaces');
    await page.getByText(/\d+ nodos ·/).waitFor({ state: 'visible' });
    await page.getByRole('group', { name: 'Grafo global del vault' }).waitFor({ state: 'visible' });

    const node = page.getByRole('main').getByRole('button', { name: 'Enlace 01' });
    await node.waitFor({ state: 'visible' });
    await node.click();

    await page.waitForURL(`**/nota/${ENLACE_01_ID}`);
    expect(page.url()).toContain(ENLACE_01_ID);

    await page.close();
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}, 120_000);

it('REQ-GRAPH-04: every card is in view without overlaps, and a focused card stays in view', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-e2e-web-graph-cards-'));
  const vault = join(parent, 'vault');
  cpSync(DEMO, vault, { recursive: true });
  try {
    const { url } = (await startServe(vault)).json.data;
    const page = await newWebPage(browser);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 950 });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.goto(new URL('/grafo', url).toString(), { waitUntil: 'networkidle' });
      const cards = page.locator('.graph-view__node');
      await cards.first().waitFor({ state: 'visible' });
      expect(await cards.count()).toBe(16);

      const canvas = await page.locator('.graph-view__canvas').boundingBox();
      if (canvas === null) {
        throw new Error('graph canvas has no box');
      }
      const boxes = await page
        .locator('.graph-view__card')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      for (const [index, a] of boxes.entries()) {
        expect(a.left).toBeGreaterThanOrEqual(canvas.x);
        expect(a.right).toBeLessThanOrEqual(canvas.x + canvas.width);
        expect(a.top).toBeGreaterThanOrEqual(canvas.y);
        expect(a.bottom).toBeLessThanOrEqual(canvas.y + canvas.height);
        for (const b of boxes.slice(index + 1)) {
          const apart =
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
          expect(apart).toBe(true);
        }
      }

      const zoomIn = page.getByRole('button', { name: 'Acercar' });
      for (let step = 0; step < 6; step += 1) {
        await zoomIn.click();
      }
      // Start at the last filter: the note list comes first in the page and would use up the steps.
      await page.getByRole('main').getByRole('checkbox').last().press('Tab');
      let focusedCards = 0;
      for (let step = 0; step < 40; step += 1) {
        const focused = await page.evaluate(() => {
          const card = document.activeElement
            ?.closest('.graph-view__node')
            ?.querySelector('.graph-view__card');
          const board = document.querySelector('.graph-view__canvas');
          if (card === null || card === undefined || board === null) {
            return null;
          }
          const a = card.getBoundingClientRect();
          const b = board.getBoundingClientRect();
          return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
        });
        expect(focused).not.toBe(false);
        focusedCards += focused === true ? 1 : 0;
        await page.keyboard.press('Tab');
      }
      expect(focusedCards).toBeGreaterThanOrEqual(16);
    }
    await page.close();
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}, 120_000);
