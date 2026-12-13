import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { EXIT_CODES, isUlid } from '@gaveta/core';
import { vaultPath } from '@gaveta/fixtures';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { invokeMcpTool } from './invoke.ts';
import { findMcpToolDefinition } from './tool-definitions.ts';
import { commands } from '../registry.ts';
import {
  MCP_TOOL_RESOURCE_LINK_CAP,
  appendMcpResourceLinks,
  extractNoteRefsFromSuccessEnvelope,
  noteRefsToResourceLinkBlocks,
} from './enrich-response.ts';
import { buildGavetaNoteUri } from './resources.ts';

const BACKLINKS_FIXTURE = vaultPath('backlinks');
const FIXTURE_NOTE_X_ID = '01M5HGV8800000000000000001';
const bin = join(fileURLToPath(new URL('../../bin/gaveta.js', import.meta.url)));

async function withBacklinksVault(run: (vault: string) => Promise<void>): Promise<void> {
  const parent = await mkdtemp(join(tmpdir(), 'gaveta-mcp-enrich-'));
  const vault = join(parent, 'vault');
  try {
    await cp(BACKLINKS_FIXTURE, vault, { recursive: true });
    await run(vault);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
}

function snapshotContent(
  content: readonly { readonly type: string; readonly uri?: string; readonly name?: string }[],
) {
  return content.map((block) => {
    if (block.type === 'text') {
      return { type: 'text' };
    }
    return {
      type: block.type,
      uri: block.uri,
      name: block.name,
    };
  });
}

describe('appendMcpResourceLinks', () => {
  it('enriches read with a resource_link for the note id', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_LANG: 'en' } };
      const tool = findMcpToolDefinition(commands, 'read');
      expect(tool).toBeDefined();
      if (tool === undefined) {
        return;
      }
      const result = await invokeMcpTool(tool, { ref: 'Nota X', vault, as: 'text' }, ctx);
      expect(result.exitCode).toBe(EXIT_CODES.ok);
      const links = await appendMcpResourceLinks('read', result.exitCode, result.stdout, ctx);
      expect(links).toMatchObject([
        {
          type: 'resource_link',
          uri: buildGavetaNoteUri(FIXTURE_NOTE_X_ID),
          name: 'Nota X',
        },
      ]);
      const content = [{ type: 'text' as const, text: result.stdout }, ...links];
      expect(snapshotContent(content)).toMatchSnapshot();
    });
  });

  it('enriches search hits with resource_link blocks', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_LANG: 'en' } };
      const tool = findMcpToolDefinition(commands, 'search');
      expect(tool).toBeDefined();
      if (tool === undefined) {
        return;
      }
      const result = await invokeMcpTool(tool, { consulta: 'Nota X', vault, limit: '3' }, ctx);
      expect(result.exitCode).toBe(EXIT_CODES.ok);
      const links = await appendMcpResourceLinks('search', result.exitCode, result.stdout, ctx);
      expect(links.length).toBeGreaterThan(0);
      for (const block of links) {
        expect(block.type).toBe('resource_link');
        expect(block.uri).toMatch(/^gaveta:\/\/note\//);
        expect(isUlid(block.uri.replace('gaveta://note/', ''))).toBe(true);
        expect(typeof block.name).toBe('string');
      }
      const content = [{ type: 'text' as const, text: result.stdout }, ...links];
      expect(snapshotContent(content)).toMatchSnapshot();
    });
  });

  it('enriches backlinks with resource_link blocks for source notes', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_LANG: 'en' } };
      const tool = findMcpToolDefinition(commands, 'backlinks');
      expect(tool).toBeDefined();
      if (tool === undefined) {
        return;
      }
      const result = await invokeMcpTool(tool, { ref: 'Nota X', vault }, ctx);
      expect(result.exitCode).toBe(EXIT_CODES.ok);
      const links = await appendMcpResourceLinks('backlinks', result.exitCode, result.stdout, ctx);
      expect(links.length).toBeGreaterThan(1);
      const content = [{ type: 'text' as const, text: result.stdout }, ...links];
      expect(snapshotContent(content)).toMatchSnapshot();
    });
  });

  it('enriches links with resource_link blocks for targets', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_LANG: 'en' } };
      const tool = findMcpToolDefinition(commands, 'links');
      expect(tool).toBeDefined();
      if (tool === undefined) {
        return;
      }
      const result = await invokeMcpTool(tool, { ref: 'formas-de-enlace.html', vault }, ctx);
      expect(result.exitCode).toBe(EXIT_CODES.ok);
      const links = await appendMcpResourceLinks('links', result.exitCode, result.stdout, ctx);
      expect(links.length).toBeGreaterThan(0);
      const content = [{ type: 'text' as const, text: result.stdout }, ...links];
      expect(snapshotContent(content)).toMatchSnapshot();
    });
  });

  it('returns no resource links on tool failure or unsupported tools', async () => {
    await withBacklinksVault(async (vault) => {
      const ctx = { cwd: vault, env: { ...process.env, GAVETA_LANG: 'en' } };
      const read = findMcpToolDefinition(commands, 'read');
      expect(read).toBeDefined();
      if (read === undefined) {
        return;
      }
      const failed = await invokeMcpTool(read, { ref: 'missing-note-xyz', vault }, ctx);
      expect(failed.exitCode).not.toBe(EXIT_CODES.ok);
      const none = await appendMcpResourceLinks('read', failed.exitCode, failed.stdout, ctx);
      expect(none).toEqual([]);

      const init = findMcpToolDefinition(commands, 'init');
      expect(init).toBeDefined();
      if (init === undefined) {
        return;
      }
      const okInit = await invokeMcpTool(init, { vault: join(vault, 'nested') }, ctx);
      const initLinks = await appendMcpResourceLinks('init', okInit.exitCode, okInit.stdout, ctx);
      expect(initLinks).toEqual([]);
    });
  });
});

/** Deterministic ULIDs for cap tests (matches resources.test.ts). */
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

describe('noteRefsToResourceLinkBlocks', () => {
  it('deduplicates ids and stops at the documented cap', () => {
    const indexed = new Map<string, { title: string }>();
    const candidates: { id: string; title: string }[] = [];
    for (let index = 0; index < MCP_TOOL_RESOURCE_LINK_CAP + 10; index += 1) {
      const id = testCreateUlid(1_700_000_000_000, index);
      expect(isUlid(id)).toBe(true);
      indexed.set(id, { title: `Note ${String(index)}` });
      candidates.push({ id, title: `Note ${String(index)}` });
      candidates.push({ id, title: `Duplicate ${String(index)}` });
    }
    const blocks = noteRefsToResourceLinkBlocks(candidates, indexed);
    expect(blocks).toHaveLength(MCP_TOOL_RESOURCE_LINK_CAP);
    const uris = new Set(blocks.map((block) => block.uri));
    expect(uris.size).toBe(MCP_TOOL_RESOURCE_LINK_CAP);
  });

  it('drops ids that are not in the vault index', () => {
    const indexed = new Map([[FIXTURE_NOTE_X_ID, { title: 'Nota X' }]]);
    const blocks = noteRefsToResourceLinkBlocks(
      [
        { id: FIXTURE_NOTE_X_ID, title: 'Nota X' },
        { id: '01M5HGV8800000000000000999', title: 'Ghost' },
      ],
      indexed,
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.uri).toBe(buildGavetaNoteUri(FIXTURE_NOTE_X_ID));
  });
});

describe('extractNoteRefsFromSuccessEnvelope', () => {
  it('parses read search backlinks and links data shapes', () => {
    const read = extractNoteRefsFromSuccessEnvelope('read', {
      ok: true,
      data: { id: FIXTURE_NOTE_X_ID, title: 'Nota X' },
    });
    expect(read).toEqual([{ id: FIXTURE_NOTE_X_ID, title: 'Nota X' }]);

    const search = extractNoteRefsFromSuccessEnvelope('search', {
      ok: true,
      data: {
        hits: [{ id: FIXTURE_NOTE_X_ID, title: 'Nota X' }],
      },
    });
    expect(search).toEqual([{ id: FIXTURE_NOTE_X_ID, title: 'Nota X' }]);

    const backlinks = extractNoteRefsFromSuccessEnvelope('backlinks', {
      ok: true,
      data: {
        backlinks: [{ sourceId: FIXTURE_NOTE_X_ID, sourceTitle: 'Src' }],
      },
    });
    expect(backlinks).toEqual([{ id: FIXTURE_NOTE_X_ID, title: 'Src' }]);

    const links = extractNoteRefsFromSuccessEnvelope('links', {
      ok: true,
      data: {
        links: [{ target: { id: FIXTURE_NOTE_X_ID, title: 'Tgt' } }],
      },
    });
    expect(links).toEqual([{ id: FIXTURE_NOTE_X_ID, title: 'Tgt' }]);
  });
});

describe('MCP stdio integration', () => {
  it('returns resource_link blocks after read via the stdio client', async () => {
    await withBacklinksVault(async (vault) => {
      const parent = join(vault, '..');
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [bin, 'mcp'],
        cwd: parent,
        env: { ...process.env, GAVETA_LANG: 'en', GAVETA_VAULT: vault },
        stderr: 'pipe',
      });
      const client = new Client({ name: 'gaveta-enrich-e2e', version: '0.0.0' });
      await client.connect(transport);
      try {
        const result = await client.callTool({
          name: 'read',
          arguments: { ref: 'Nota X', vault, as: 'text' },
        });
        expect(result.isError).not.toBe(true);
        if (!Array.isArray(result.content) || result.content.length < 2) {
          throw new Error('expected text and resource_link content blocks');
        }
        const textBlock: unknown = result.content[0];
        expect(textBlock).toMatchObject({ type: 'text' });
        const linkBlock: unknown = result.content[1];
        expect(linkBlock).toMatchObject({
          type: 'resource_link',
          uri: buildGavetaNoteUri(FIXTURE_NOTE_X_ID),
          name: 'Nota X',
        });
      } finally {
        await client.close();
      }
    });
  });
});
