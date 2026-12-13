import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import { EXIT_CODES, isUlid, openVaultIndex } from '@gaveta/core';
import { vaultPath } from '@gaveta/fixtures';
import { expect, it, describe } from 'vitest';
import { invokeMcpTool } from './invoke.ts';
import { findMcpToolDefinition } from './tool-definitions.ts';
import { commands } from '../registry.ts';
import {
  GAVETA_NOTE_OUTLINE_URI_TEMPLATE,
  GAVETA_NOTE_RESOURCE_LIST_PAGE_SIZE,
  GAVETA_NOTE_URI_TEMPLATE,
  buildGavetaNoteUri,
  collectAllGavetaNoteResourceUris,
  listGavetaNoteResources,
  parseGavetaNoteUri,
  readGavetaNoteResource,
} from './resources.ts';

const BACKLINKS_FIXTURE = vaultPath('backlinks');
const EMPTY_FIXTURE = vaultPath('empty');
const FIXTURE_NOTE_ID = '01M5HGV8800000000000000001';
const bin = join(fileURLToPath(new URL('../../bin/gaveta.js', import.meta.url)));

function readResourceJsonText(contents: ReadResourceResult['contents']): string {
  const block = contents[0];
  if (block === undefined) {
    return '{}';
  }
  if (!('text' in block) || typeof block.text !== 'string') {
    return '{}';
  }
  return block.text;
}

async function withBacklinksVault(run: (vault: string) => Promise<void>): Promise<void> {
  const parent = await mkdtemp(join(tmpdir(), 'gaveta-mcp-res-'));
  const vault = join(parent, 'vault');
  try {
    await cp(BACKLINKS_FIXTURE, vault, { recursive: true });
    await run(vault);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
}

/** Deterministic ULIDs for bulk list tests (no cross-package core import). */
function testCreateUlid(timeMs: number, sequence: number): string {
  const crockford = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const chars: string[] = [];
  let time = Math.max(0, Math.floor(timeMs));
  for (let index = 0; index < 10; index += 1) {
    chars.push(crockford.charAt(time % 32));
    time = Math.floor(time / 32);
  }
  chars.reverse();
  const bytes = new Uint8Array(10);
  bytes[0] = sequence & 0xff;
  bytes[1] = (sequence >> 8) & 0xff;
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5 && chars.length < 26) {
      bits -= 5;
      chars.push(crockford.charAt((buffer >> bits) & 31));
      buffer &= (1 << bits) - 1;
    }
  }
  while (chars.length < 26) {
    chars.push('0');
  }
  return chars.join('');
}

function minimalNoteHtml(id: string, title: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <meta name="gaveta:id" content="${id}" />
    <meta name="gaveta:type" content="doc" />
    <meta name="gaveta:created" content="2026-10-22T10:00:00Z" />
    <link rel="stylesheet" href=".gaveta/theme.css" />
  </head>
  <body>
    <article><h1>${title}</h1><p>bulk fixture</p></article>
  </body>
</html>
`;
}

async function withBulkNoteVault(
  count: number,
  run: (vault: string, ids: readonly string[]) => Promise<void>,
): Promise<void> {
  const parent = await mkdtemp(join(tmpdir(), 'gaveta-mcp-bulk-'));
  const vault = join(parent, 'vault');
  try {
    await cp(EMPTY_FIXTURE, vault, { recursive: true });
    await mkdir(join(vault, 'bulk'), { recursive: true });
    const ids: string[] = [];
    const baseTime = 1_700_000_000_000;
    for (let index = 0; index < count; index += 1) {
      const id = testCreateUlid(baseTime + index, index);
      ids.push(id);
      const file = join(vault, 'bulk', `note-${String(index).padStart(5, '0')}.html`);
      await writeFile(file, minimalNoteHtml(id, `Bulk ${String(index)}`), 'utf8');
    }
    const index = await openVaultIndex(vault);
    try {
      await index.rebuild();
    } finally {
      index.close();
    }
    await run(vault, ids);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
}

describe('gaveta note resource URIs', () => {
  it('builds and parses note and outline URIs', () => {
    expect(buildGavetaNoteUri(FIXTURE_NOTE_ID)).toBe(`gaveta://note/${FIXTURE_NOTE_ID}`);
    expect(buildGavetaNoteUri(FIXTURE_NOTE_ID, 'outline')).toBe(
      `gaveta://note/${FIXTURE_NOTE_ID}/outline`,
    );
    expect(parseGavetaNoteUri(`gaveta://note/${FIXTURE_NOTE_ID}`)).toEqual({
      noteId: FIXTURE_NOTE_ID,
      variant: 'note',
    });
    expect(parseGavetaNoteUri(`gaveta://note/${FIXTURE_NOTE_ID}/outline`)).toEqual({
      noteId: FIXTURE_NOTE_ID,
      variant: 'outline',
    });
  });

  it('rejects non-ULID note ids in URIs', () => {
    expect(() => parseGavetaNoteUri('gaveta://note/nota-x.html')).toThrow();
    expect(() => parseGavetaNoteUri('gaveta://note/../../../etc/passwd')).toThrow();
  });
});

describe('readGavetaNoteResource', () => {
  it('returns metadata JSON with the same hash as gaveta read --json', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' } };
      const uri = buildGavetaNoteUri(FIXTURE_NOTE_ID);
      const resource = await readGavetaNoteResource(uri, ctx);
      const body = JSON.parse(readResourceJsonText(resource.contents)) as {
        ok: boolean;
        data: {
          id: string;
          hash: string;
          title: string;
          type: string;
          path: string;
          tags: string[];
        };
      };
      expect(body.ok).toBe(true);
      expect(body.data.id).toBe(FIXTURE_NOTE_ID);
      expect(isUlid(body.data.id)).toBe(true);
      expect(body.data.tags).toContain('fixture');

      const readTool = findMcpToolDefinition(commands, 'read');
      expect(readTool).toBeDefined();
      if (readTool === undefined) {
        return;
      }
      const cli = await invokeMcpTool(readTool, { ref: FIXTURE_NOTE_ID, vault, as: 'html' }, ctx);
      expect(cli.exitCode).toBe(EXIT_CODES.ok);
      const cliBody = JSON.parse(cli.stdout) as { ok: boolean; data: { hash: string } };
      expect(cliBody.data.hash).toBe(body.data.hash);
    });
  });

  it('returns outline variant JSON', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' } };
      const uri = buildGavetaNoteUri(FIXTURE_NOTE_ID, 'outline');
      const resource = await readGavetaNoteResource(uri, ctx);
      const body = JSON.parse(readResourceJsonText(resource.contents)) as {
        ok: boolean;
        data: { outline: { sections: unknown[] } };
      };
      expect(body.ok).toBe(true);
      expect(Array.isArray(body.data.outline.sections)).toBe(true);
    });
  });

  it('returns a stable JSON error envelope for an unknown ULID', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' } };
      const missing = '01JB7Z3K9QX4T5M2N8V6R0WYHD';
      expect(isUlid(missing)).toBe(true);
      const resource = await readGavetaNoteResource(buildGavetaNoteUri(missing), ctx);
      const body = JSON.parse(readResourceJsonText(resource.contents)) as {
        ok: boolean;
        command: string;
        error: { code: string; message: string; hint: string };
      };
      expect(body.ok).toBe(false);
      expect(body.command).toBe('mcp.resource');
      expect(body.error.code).toBe('E_REF_NOT_FOUND');
      expect(body.error.message.length).toBeGreaterThan(0);
      expect(body.error.hint.length).toBeGreaterThan(0);
    });
  });

  it('returns E_ARG_INVALID for a non-ULID id', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' } };
      await expect(readGavetaNoteResource('gaveta://note/nota-x.html', ctx)).rejects.toMatchObject({
        code: 'E_ARG_INVALID',
      });
    });
  });
});

describe('listGavetaNoteResources', () => {
  it('enumerates indexed notes with gaveta:// URIs', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' } };
      const listed = await listGavetaNoteResources(ctx);
      expect(listed.resources.length).toBeGreaterThan(0);
      const hit = listed.resources.find((item) => item.uri === buildGavetaNoteUri(FIXTURE_NOTE_ID));
      expect(hit).toBeDefined();
      expect(hit?.mimeType).toBe('application/json');
    });
  });

  it('paginates so every indexed note is reachable when the vault exceeds one page', async () => {
    const total = GAVETA_NOTE_RESOURCE_LIST_PAGE_SIZE + 25;
    await withBulkNoteVault(total, async (vault, ids) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' } };
      const listed = await collectAllGavetaNoteResourceUris(ctx);
      expect(listed.length).toBe(total);
      const expected = new Set(ids.map((id) => buildGavetaNoteUri(id)));
      for (const uri of listed) {
        expected.delete(uri);
      }
      expect(expected.size).toBe(0);
    });
  });
});

describe('MCP server resource templates', () => {
  it('registers gaveta://note/{noteId} templates on stdio', async () => {
    await withBacklinksVault(async (vault) => {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [bin, 'mcp'],
        cwd: vault,
        env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' },
        stderr: 'pipe',
      });
      const client = new Client({ name: 'gaveta-mcp-res-test', version: '0.0.0' });
      await client.connect(transport);
      try {
        const templates = await client.listResourceTemplates();
        const uris = templates.resourceTemplates.map((item) => item.uriTemplate).sort();
        expect(uris).toContain(GAVETA_NOTE_URI_TEMPLATE);
        expect(uris).toContain(GAVETA_NOTE_OUTLINE_URI_TEMPLATE);

        const read = await client.readResource({
          uri: buildGavetaNoteUri(FIXTURE_NOTE_ID),
        });
        const body = JSON.parse(readResourceJsonText(read.contents)) as {
          ok: boolean;
          data: { id: string };
        };
        expect(body.ok).toBe(true);
        expect(body.data.id).toBe(FIXTURE_NOTE_ID);
      } finally {
        await client.close();
      }
    });
  });

  it('returns every note via resources/list cursors over stdio', async () => {
    const total = GAVETA_NOTE_RESOURCE_LIST_PAGE_SIZE + 25;
    await withBulkNoteVault(total, async (vault, ids) => {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [bin, 'mcp'],
        cwd: vault,
        env: { ...process.env, GAVETA_VAULT: vault, GAVETA_LANG: 'en' },
        stderr: 'pipe',
      });
      const client = new Client({ name: 'gaveta-mcp-list-pages', version: '0.0.0' });
      await client.connect(transport);
      try {
        const uris: string[] = [];
        let cursor: string | undefined;
        let pages = 0;
        do {
          pages += 1;
          const page = await client.listResources(cursor === undefined ? {} : { cursor });
          expect(page.resources.length).toBeLessThanOrEqual(GAVETA_NOTE_RESOURCE_LIST_PAGE_SIZE);
          if (page.nextCursor === undefined) {
            expect(page.resources.length).toBe(total - uris.length);
          } else {
            expect(page.resources.length).toBe(GAVETA_NOTE_RESOURCE_LIST_PAGE_SIZE);
          }
          uris.push(...page.resources.map((item) => item.uri));
          cursor = page.nextCursor;
        } while (cursor !== undefined);
        expect(pages).toBeGreaterThan(1);
        expect(uris.length).toBe(total);
        const expected = new Set(ids.map((id) => buildGavetaNoteUri(id)));
        for (const uri of uris) {
          expected.delete(uri);
        }
        expect(expected.size).toBe(0);
      } finally {
        await client.close();
      }
    });
  });
});
