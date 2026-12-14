import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initVault, normalizeNote } from '@gaveta/core';
import { chromium, type Browser } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { buildGavetaNoteUri } from '../apps/web/src/links/gaveta-note-link.ts';
import { ensureWebBuilt, GAVETA_BIN, newWebPage, parseJson } from './helpers.ts';

const NOTE_ID = '01JB7Z3K9QX4T5M2N8V6R0WYHF';
const CREATED = '2026-10-22T12:00:00.000Z';

const children: ReturnType<typeof spawn>[] = [];
let browser: Browser;

function buildSectionDeepLinkNoteHtml(): string {
  const filler = '<p>padding</p>\n'.repeat(120);
  const body = [
    '<article>',
    '<h1>Secciones</h1>',
    `<section id="arriba">${filler}<p id="arriba-marker">arriba</p></section>`,
    '<section id="abajo"><p id="abajo-marker">abajo</p></section>',
    '</article>',
  ].join('');
  const shell = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Secciones</title><meta name="gaveta:id" content="${NOTE_ID}"><meta name="gaveta:type" content="doc"><meta name="gaveta:created" content="${CREATED}"></head><body>${body}</body></html>`;
  const normalized = normalizeNote(shell, { notePath: 'section-deep-link.html' });
  if (!normalized.ok || normalized.html === null) {
    throw new Error('failed to normalize section deep link fixture');
  }
  return normalized.html;
}

async function startServe(vault: string): Promise<{ port: number; token: string; url: string }> {
  const child = spawn(process.execPath, [GAVETA_BIN, 'serve', '--json', '--port', '0'], {
    cwd: vault,
    env: { ...process.env, GAVETA_VAULT: vault },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  let stdout = '';
  let settled = false;
  return await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
      if (!settled && stdout.includes('"schemaVersion"')) {
        settled = true;
        const json = parseJson(stdout) as { data: { port: number; token: string; url: string } };
        resolve(json.data);
      }
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (!settled && code !== 0) {
        reject(new Error(`serve failed: ${String(code)}`));
      }
    });
  });
}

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

it('T5.8: a section hash scrolls the render iframe and copy link matches gaveta read', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-web-section-hash-'));
  const vault = join(parent, 'vault');
  try {
    mkdirSync(vault, { recursive: true });
    await initVault({ cwd: vault });
    writeFileSync(join(vault, 'section-deep-link.html'), buildSectionDeepLinkNoteHtml(), 'utf8');
    const started = await startServe(vault);
    const noteUrl = new URL(started.url);
    noteUrl.pathname = `/nota/${NOTE_ID}`;
    noteUrl.hash = 'abajo';
    noteUrl.searchParams.set('token', started.token);

    const page = await newWebPage(browser);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(noteUrl.toString(), { waitUntil: 'networkidle' });
    expect(page.url()).not.toContain('token=');

    const frame = page.frameLocator('[data-testid="note-render-frame"]');
    const target = frame.locator('#abajo-marker');
    await target.waitFor({ state: 'visible', timeout: 30_000 });

    await expect
      .poll(async () => {
        return await frame.locator('html').evaluate(() => window.scrollY);
      })
      .toBeGreaterThan(200);

    await page.getByTestId('copy-gaveta-link').click();
    await expect
      .poll(async () => {
        return await page.evaluate(() => navigator.clipboard.readText());
      })
      .toBe(buildGavetaNoteUri(NOTE_ID, 'abajo'));

    await page.close();
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}, 120_000);
