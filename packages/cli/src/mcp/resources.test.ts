import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import { EXIT_CODES, isUlid } from '@gaveta/core';
import { vaultPath } from '@gaveta/fixtures';
import { expect, it, describe } from 'vitest';
import { invokeMcpTool } from './invoke.ts';
import { findMcpToolDefinition } from './tool-definitions.ts';
import { commands } from '../registry.ts';
import {
  GAVETA_NOTE_OUTLINE_URI_TEMPLATE,
  GAVETA_NOTE_URI_TEMPLATE,
  buildGavetaNoteUri,
  listGavetaNoteResources,
  parseGavetaNoteUri,
  readGavetaNoteResource,
} from './resources.ts';

const BACKLINKS_FIXTURE = vaultPath('backlinks');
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
});
