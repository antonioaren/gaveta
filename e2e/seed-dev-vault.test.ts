import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_DEV_VAULT_DIR,
  SEED_NOTE_PATHS,
  SEED_VERSION,
  resolveSeedVaultRoot,
  seedDevVault,
} from '../tests/lib/seed-dev-vault.ts';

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

describe('seedDevVault', { concurrent: false }, () => {
  let parent = '';
  let vaultRoot = '';
  const neighbor = () => join(parent, 'outside-neighbor.txt');

  beforeAll(async () => {
    parent = mkdtempSync(join(tmpdir(), 'gaveta-seed-test-'));
    writeFileSync(neighbor(), 'untouched', 'utf8');
    vaultRoot = join(parent, 'vault');
    await seedDevVault(vaultRoot);
  });

  afterAll(() => {
    if (parent.length > 0) {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('writes expected notes, seed manifest, and passes validate', () => {
    for (const relative of SEED_NOTE_PATHS) {
      expect(readFileSync(join(vaultRoot, relative), 'utf8').length).toBeGreaterThan(20);
    }
    const manifest = JSON.parse(
      readFileSync(join(vaultRoot, '.gaveta', 'seed-version.json'), 'utf8'),
    ) as { version: number; paths: readonly string[] };
    expect(manifest.version).toBe(SEED_VERSION);
    expect(manifest.paths).toEqual(SEED_NOTE_PATHS);
    runValidate(vaultRoot);
    expect(readFileSync(neighbor(), 'utf8')).toBe('untouched');
  });

  it('is idempotent on a second run', async () => {
    await seedDevVault(vaultRoot);
    for (const relative of SEED_NOTE_PATHS) {
      expect(readFileSync(join(vaultRoot, relative), 'utf8').length).toBeGreaterThan(20);
    }
    runValidate(vaultRoot);
    expect(readFileSync(neighbor(), 'utf8')).toBe('untouched');
  });
});
