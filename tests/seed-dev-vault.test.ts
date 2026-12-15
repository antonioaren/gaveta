import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import {
  DEFAULT_DEV_VAULT_DIR,
  SEED_NOTE_PATHS,
  SEED_VERSION,
  resolveSeedVaultRoot,
  seedDevVault,
} from './lib/seed-dev-vault.ts';

const REPO_ROOT = join(import.meta.dirname, '..');
const GAVETA_BIN = join(REPO_ROOT, 'packages/cli/bin/gaveta.js');

function runValidate(vaultRoot: string): void {
  const validate = spawnSync(
    process.execPath,
    [GAVETA_BIN, 'validate', '--json', '--vault', vaultRoot],
    { cwd: vaultRoot, encoding: 'utf8' },
  );
  expect(validate.status).toBe(0);
  const body = JSON.parse(validate.stdout) as { ok: boolean };
  expect(body.ok).toBe(true);
}

it('resolveSeedVaultRoot defaults to .dev-vault', () => {
  expect(resolveSeedVaultRoot()).toBe(DEFAULT_DEV_VAULT_DIR);
  expect(resolveSeedVaultRoot('')).toBe(DEFAULT_DEV_VAULT_DIR);
  expect(resolveSeedVaultRoot('custom/path')).toBe('custom/path');
});

it('seedDevVault writes expected notes, passes validate, and is idempotent', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-seed-test-'));
  const neighbor = join(parent, 'outside-neighbor.txt');
  try {
    writeFileSync(neighbor, 'untouched', 'utf8');
    const vaultRoot = join(parent, 'vault');
    await seedDevVault(vaultRoot);
    for (const relative of SEED_NOTE_PATHS) {
      expect(readFileSync(join(vaultRoot, relative), 'utf8').length).toBeGreaterThan(20);
    }
    const manifest = JSON.parse(
      readFileSync(join(vaultRoot, '.gaveta', 'seed-version.json'), 'utf8'),
    ) as { version: number; paths: readonly string[] };
    expect(manifest.version).toBe(SEED_VERSION);
    expect(manifest.paths).toEqual(SEED_NOTE_PATHS);
    runValidate(vaultRoot);

    await seedDevVault(vaultRoot);
    for (const relative of SEED_NOTE_PATHS) {
      expect(readFileSync(join(vaultRoot, relative), 'utf8').length).toBeGreaterThan(20);
    }
    runValidate(vaultRoot);

    expect(readFileSync(neighbor, 'utf8')).toBe('untouched');
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
