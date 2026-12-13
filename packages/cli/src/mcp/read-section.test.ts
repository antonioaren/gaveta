import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXIT_CODES } from '@gaveta/core';
import { expect, it } from 'vitest';
import { findMcpToolDefinition } from './tool-definitions.ts';
import { invokeMcpTool } from './invoke.ts';
import { commands } from '../registry.ts';

it('reads a scoped section through the MCP read tool', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-mcp-section-'));
  const vault = join(parent, 'vault');
  try {
    const initTool = findMcpToolDefinition(commands, 'init');
    const newTool = findMcpToolDefinition(commands, 'new');
    const readTool = findMcpToolDefinition(commands, 'read');
    expect(initTool).toBeDefined();
    expect(newTool).toBeDefined();
    expect(readTool).toBeDefined();
    if (initTool === undefined || newTool === undefined || readTool === undefined) {
      return;
    }

    const init = await invokeMcpTool(
      initTool,
      { vault },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    expect(init.exitCode).toBe(EXIT_CODES.ok);

    const created = await invokeMcpTool(
      newTool,
      {
        titulo: 'Anchor note',
        type: 'doc',
        vault,
        content:
          '<article><h1>Anchor note</h1><section id="intro"><p>Intro only</p></section><section id="other"><p>Other</p></section></article>',
      },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    expect(created.exitCode).toBe(EXIT_CODES.ok);

    const read = await invokeMcpTool(
      readTool,
      { ref: 'Anchor note#intro', as: 'text', vault },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    expect(read.exitCode).toBe(EXIT_CODES.ok);
    const envelope = JSON.parse(read.stdout) as {
      ok: boolean;
      data: { section?: string; text?: string };
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data.section).toBe('intro');
    expect(envelope.data.text).toContain('Intro only');
    expect(envelope.data.text).not.toContain('Other');
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
