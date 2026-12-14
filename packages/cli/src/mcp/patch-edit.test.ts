import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXIT_CODES } from '@gaveta/core';
import { expect, it } from 'vitest';
import { findMcpToolDefinition } from './tool-definitions.ts';
import { invokeMcpTool } from './invoke.ts';
import { invokePatchEditTool, MCP_PATCH_EDIT_TOOL } from './patch-edit.ts';
import { commands } from '../registry.ts';

it('patches a note section through invokePatchEditTool', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-mcp-patch-'));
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

    await invokeMcpTool(initTool, { vault }, { cwd: parent, env: { GAVETA_LANG: 'en' } });
    await invokeMcpTool(
      newTool,
      {
        titulo: 'Patch target',
        type: 'doc',
        vault,
        content:
          '<article><h1>Patch target</h1><section id="body"><p>before</p></section></article>',
      },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );

    const read = await invokeMcpTool(
      readTool,
      { ref: 'Patch target#body', as: 'html', vault },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    expect(read.exitCode).toBe(EXIT_CODES.ok);
    const readBody = JSON.parse(read.stdout) as { ok: boolean; data: { hash: string } };
    expect(readBody.ok).toBe(true);

    const patched = await invokePatchEditTool(
      {
        vault,
        ref: 'Patch target#body',
        if_match: readBody.data.hash,
        edits: [{ old_string: 'before', new_string: 'after' }],
      },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    expect(patched.exitCode).toBe(EXIT_CODES.ok);
    const envelope = JSON.parse(patched.stdout) as {
      ok: boolean;
      command: string;
      data: { hash: string };
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.command).toBe(MCP_PATCH_EDIT_TOOL);
    expect(envelope.data.hash).not.toBe(readBody.data.hash);

    const validateTool = findMcpToolDefinition(commands, 'validate');
    expect(validateTool).toBeDefined();
    if (validateTool !== undefined) {
      const validate = await invokeMcpTool(
        validateTool,
        { vault },
        { cwd: parent, env: { GAVETA_LANG: 'en' } },
      );
      expect(validate.exitCode).toBe(EXIT_CODES.ok);
    }
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

it('returns E_PATCH_AMBIGUOUS without writing when old_string is not unique', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-mcp-patch-amb-'));
  const vault = join(parent, 'vault');
  try {
    const initTool = findMcpToolDefinition(commands, 'init');
    const newTool = findMcpToolDefinition(commands, 'new');
    const readTool = findMcpToolDefinition(commands, 'read');
    if (initTool === undefined || newTool === undefined || readTool === undefined) {
      return;
    }
    await invokeMcpTool(initTool, { vault }, { cwd: parent, env: { GAVETA_LANG: 'en' } });
    await invokeMcpTool(
      newTool,
      {
        titulo: 'Dup',
        type: 'doc',
        vault,
        content: '<article><h1>Dup</h1><p>tok</p><p>tok</p></article>',
      },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    const read = await invokeMcpTool(
      readTool,
      { ref: 'Dup', as: 'html', vault },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    const readBody = JSON.parse(read.stdout) as { data: { hash: string } };
    const beforePath = join(vault, 'dup.html');
    const beforeBytes = readFileSync(beforePath);

    const patched = await invokePatchEditTool(
      {
        vault,
        ref: 'Dup',
        if_match: readBody.data.hash,
        edits: [{ old_string: 'tok', new_string: 'x' }],
      },
      { cwd: parent, env: { GAVETA_LANG: 'en' } },
    );
    expect(patched.exitCode).toBe(EXIT_CODES.validation);
    const body = JSON.parse(patched.stdout) as { ok: boolean; error: { code: string } };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('E_PATCH_AMBIGUOUS');
    expect(readFileSync(beforePath).equals(beforeBytes)).toBe(true);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
