import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import {
  ensureWebBuilt,
  GAVETA_BIN,
  initVault,
  newWebPage,
  parseJson,
  removeTempTree,
  type JsonEnvelope,
} from './helpers.ts';

const NOTE_ACTIVE = '01JB7Z3K9QX4T5M2N8V6R0WYHA';
const NOTE_PLAIN = '01JB8A2M4R7C9D1E3F5G7H9J0K';

const children: ReturnType<typeof spawn>[] = [];
let browser: Browser;

function noteHtml(options: {
  readonly title: string;
  readonly id: string;
  readonly body: string;
  readonly status?: string;
}): string {
  const head = [
    '<meta charset="utf-8">',
    `<title>${options.title}</title>`,
    `<meta name="gaveta:id" content="${options.id}">`,
    `<meta name="gaveta:type" content="doc">`,
    '<meta name="gaveta:created" content="2026-10-22T10:00:00Z">',
  ];
  if (options.status !== undefined) {
    head.push(`<meta name="gaveta:status" content="${options.status}">`);
  }
  return `<!doctype html><html lang="es"><head>${head.join('')}</head><body><article><h1>${options.title}</h1><p>${options.body}</p></article></body></html>`;
}

function runGaveta(args: readonly string[], cwd: string): void {
  const result = spawnSync(process.execPath, [GAVETA_BIN, ...args], {
    cwd,
    env: { ...process.env, GAVETA_VAULT: cwd, GAVETA_LANG: 'es' },
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(result.stdout + result.stderr);
  }
}

function startServe(vault: string): Promise<{
  json: JsonEnvelope<{ port: number; token: string; url: string }>;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [GAVETA_BIN, 'serve', '--json', '--port', '0'], {
      cwd: vault,
      env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'es' },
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
    child.on('error', reject);
    child.on('exit', (code) => {
      if (!settled && code !== 0) {
        reject(new Error(`serve exited with ${String(code)}`));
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

it('filters explorer notes by lifecycle status chip', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-e2e-status-'));
  const vault = join(parent, 'vault');
  mkdirSync(vault, { recursive: true });
  try {
    const init = initVault(vault);
    expect(init.status).toBe(0);
    writeFileSync(
      join(vault, 'activa.html'),
      noteHtml({ title: 'Activa', id: NOTE_ACTIVE, body: 'activa', status: 'active' }),
    );
    writeFileSync(
      join(vault, 'plana.html'),
      noteHtml({ title: 'Plana', id: NOTE_PLAIN, body: 'plana' }),
    );
    runGaveta(['reindex', '--json'], vault);

    const started = await startServe(vault);
    const page = await newWebPage(browser);
    await page.goto(started.json.data.url, { waitUntil: 'networkidle' });

    await page.getByTestId('explorer-note-activa.html').waitFor();
    await page.getByTestId('explorer-note-plana.html').waitFor();

    await page.getByTestId('explorer-filter-toggle').click();
    await page.getByTestId('explorer-status-chip-active').click();
    await page.getByTestId('explorer-note-activa.html').waitFor();
    await page.getByTestId('explorer-note-plana.html').waitFor({ state: 'detached' });

    const statusLabel = page.getByTestId('explorer-note-status-activa.html');
    await statusLabel.waitFor();
    expect(await statusLabel.innerText()).toBe('ACTIVA');
  } finally {
    removeTempTree(parent);
  }
});
