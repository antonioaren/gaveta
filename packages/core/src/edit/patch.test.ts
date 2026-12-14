import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GavetaOperationError,
  createDefaultVaultConfig,
  noteContentHash,
  openVaultIndex,
  patchNote,
  validateNote,
  writeVaultConfig,
} from '../index.ts';
import { MAX_PATCH_REPLACEMENT_CHARS, applyNotePatchEdits, readPatchEditRecord } from './patch.ts';

const NOTE = [
  '<!doctype html><html lang="es"><head>',
  '<meta charset="utf-8"><title>Patch</title>',
  '<meta name="gaveta:id" content="01JB7Z3K9QX4T5M2N8V6R0WYHC">',
  '<meta name="gaveta:type" content="doc">',
  '<meta name="gaveta:created" content="2026-10-22T00:00:00.000Z">',
  '<link rel="stylesheet" href=".gaveta/theme.css">',
  '</head><body><article><h1>Patch</h1>',
  '<section id="a"><p>alpha</p><p>beta</p></section>',
  '<section id="b"><p>gamma</p></section>',
  '</article></body></html>',
].join('');

describe('applyNotePatchEdits', () => {
  it('applies ordered edits on the full document', () => {
    const next = applyNotePatchEdits(
      NOTE,
      [
        { oldString: 'alpha', newString: 'ALPHA' },
        { oldString: 'ALPHA', newString: 'A' },
      ],
      null,
    );
    expect(next).toContain('<p>A</p>');
    expect(next).not.toContain('alpha');
  });

  it('scopes edits to a section inner HTML', () => {
    const next = applyNotePatchEdits(
      NOTE,
      [{ oldString: '<p>beta</p>', newString: '<p>B</p>' }],
      'a',
    );
    expect(next).toContain('<p>alpha</p>');
    expect(next).toContain('<p>B</p>');
    expect(next).toContain('<p>gamma</p>');
  });

  it('uses per-edit section_id over the default ref section', () => {
    const next = applyNotePatchEdits(
      NOTE,
      [{ sectionId: 'b', oldString: 'gamma', newString: 'GAMMA' }],
      'a',
    );
    expect(next).toContain('GAMMA');
    expect(next).toContain('alpha');
  });

  it('throws when old_string is missing in scope', () => {
    try {
      applyNotePatchEdits(NOTE, [{ oldString: 'missing', newString: 'x' }], null);
      throw new Error('expected throw');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'E_PATCH_NOT_FOUND',
        details: { index: 0 },
      });
    }
  });

  it('throws when old_string matches more than once', () => {
    const duplicated = NOTE.replace('<p>gamma</p>', '<p>dup</p><p>dup</p>');
    try {
      applyNotePatchEdits(duplicated, [{ oldString: 'dup', newString: 'x' }], null);
      throw new Error('expected throw');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'E_PATCH_AMBIGUOUS',
        details: { index: 0, matches: 2 },
      });
    }
  });

  it('rejects oversized new_string values', () => {
    const big = 'a'.repeat(MAX_PATCH_REPLACEMENT_CHARS + 1);
    expect(() => applyNotePatchEdits(NOTE, [{ oldString: 'alpha', newString: big }], null)).toThrow(
      GavetaOperationError,
    );
  });

  it('does not apply later edits after an earlier failure', () => {
    let threw = false;
    try {
      applyNotePatchEdits(
        NOTE,
        [
          { oldString: 'missing', newString: 'x' },
          { oldString: 'gamma', newString: 'G' },
        ],
        null,
      );
    } catch (error) {
      threw = true;
      expect(error).toMatchObject({ code: 'E_PATCH_NOT_FOUND', details: { index: 0 } });
    }
    expect(threw).toBe(true);
    expect(NOTE).toContain('gamma');
  });
});

describe('patchNote', () => {
  async function withVault(run: (root: string, path: string) => Promise<void>): Promise<void> {
    const root = await mkdtemp(join(tmpdir(), 'gaveta-patch-'));
    try {
      await mkdir(join(root, '.gaveta'), { recursive: true });
      await writeVaultConfig(root, createDefaultVaultConfig());
      const notePath = 'patch-note.html';
      await writeFile(join(root, notePath), NOTE, 'utf8');
      const index = await openVaultIndex(root);
      try {
        await index.rebuild();
        await run(root, notePath);
      } finally {
        index.close();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }

  it('writes through validate and returns the new hash', async () => {
    await withVault(async (root, notePath) => {
      const hash = noteContentHash(NOTE);
      const result = await patchNote({
        vaultRoot: root,
        ref: 'patch-note.html#a',
        ifMatch: hash,
        edits: [{ old_string: 'alpha', new_string: 'ALPHA' }],
      });
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      expect(result.hash).not.toBe(hash);
      const onDisk = await readFile(join(root, notePath), 'utf8');
      expect(onDisk).toContain('ALPHA');
      expect(noteContentHash(onDisk)).toBe(result.hash);
      const validation = validateNote(onDisk, { notePath });
      expect(validation.diagnostics.some((item) => item.severity === 'error')).toBe(false);
    });
  });

  it('returns E_CONFLICT without writing when if_match is stale', async () => {
    await withVault(async (root, notePath) => {
      const before = await readFile(join(root, notePath), 'utf8');
      await writeFile(join(root, notePath), NOTE.replace('alpha', 'changed-externally'), 'utf8');
      await expect(
        patchNote({
          vaultRoot: root,
          ref: notePath,
          ifMatch: noteContentHash(before),
          edits: [{ old_string: 'changed-externally', new_string: 'x' }],
        }),
      ).rejects.toMatchObject({ code: 'E_CONFLICT' });
      const after = await readFile(join(root, notePath), 'utf8');
      expect(after).toContain('changed-externally');
      expect(after).not.toContain('>x<');
    });
  });
});

describe('readPatchEditRecord', () => {
  it('parses snake_case edit fields', () => {
    const parsed = readPatchEditRecord({
      vaultRoot: '/vault',
      ref: 'n#a',
      ifMatch: `sha256:${'ab'.repeat(32)}`,
      edits: [{ section_id: 'intro', old_string: 'a', new_string: 'b' }],
    });
    expect(parsed.edits[0]?.sectionId).toBe('intro');
    expect(parsed.edits[0]?.oldString).toBe('a');
  });
});
