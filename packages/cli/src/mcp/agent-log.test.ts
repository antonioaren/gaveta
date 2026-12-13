import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AGENT_LOG_PATH,
  AGENT_LOG_ROTATED_PATH,
  initVault,
  parseVaultConfig,
  writeVaultConfig,
} from '@gaveta/core';
import { expect, it } from 'vitest';
import { commands } from '../registry.ts';
import {
  appendAgentLogLine,
  collectRefs,
  createAgentLogSession,
  operationForTool,
} from './agent-log.ts';
import { findMcpToolDefinition } from './tool-definitions.ts';

function parseLogLines(text: string): unknown[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as unknown);
}

function withVault(run: (vault: string) => Promise<void>): Promise<void> {
  const parent = mkdtempSync(join(tmpdir(), 'gaveta-agent-log-'));
  const vault = join(parent, 'vault');
  mkdirSync(vault, { recursive: true });
  return run(vault).finally(() => {
    rmSync(parent, { recursive: true, force: true });
  });
}

it('appends one JSON line per MCP tool record', async () => {
  await withVault(async (vault) => {
    await initVault({ cwd: vault });
    const session = createAgentLogSession();
    const readTool = findMcpToolDefinition(commands, 'read');
    expect(readTool).toBeDefined();
    if (readTool === undefined) {
      return;
    }
    await session.recordToolCall(readTool, { ref: 'Alpha', vault }, true, {
      cwd: vault,
      env: process.env,
    });
    await session.recordToolCall(readTool, { ref: 'Beta', vault }, false, {
      cwd: vault,
      env: process.env,
    });
    const logPath = join(vault, ...AGENT_LOG_PATH.split('/'));
    const lines = parseLogLines(readFileSync(logPath, 'utf8'));
    expect(lines).toHaveLength(2);
    const first = lines[0] as Record<string, unknown>;
    expect(first.sessionId).toBe(session.sessionId);
    expect(first.tool).toBe('read');
    expect(first.refs).toEqual(['Alpha']);
    expect(first.op).toBe('read');
    expect(first.ok).toBe(true);
    expect(first.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

it('does not write a log file when agentLog.enabled is false', async () => {
  await withVault(async (vault) => {
    await initVault({ cwd: vault });
    const config = parseVaultConfig(
      JSON.parse(readFileSync(join(vault, '.gaveta', 'config.json'), 'utf8')) as unknown,
    );
    await writeVaultConfig(vault, {
      ...config,
      agentLog: { enabled: false },
    });
    const session = createAgentLogSession();
    const statsTool = findMcpToolDefinition(commands, 'stats');
    expect(statsTool).toBeDefined();
    if (statsTool === undefined) {
      return;
    }
    await session.recordToolCall(statsTool, { vault }, true, { cwd: vault, env: process.env });
    const logPath = join(vault, ...AGENT_LOG_PATH.split('/'));
    expect(() => readFileSync(logPath, 'utf8')).toThrow();
  });
});

it('rotates the log when maxBytes is exceeded', async () => {
  await withVault(async (vault) => {
    await initVault({ cwd: vault });
    const config = parseVaultConfig(
      JSON.parse(readFileSync(join(vault, '.gaveta', 'config.json'), 'utf8')) as unknown,
    );
    await writeVaultConfig(vault, {
      ...config,
      agentLog: { enabled: true, maxBytes: 120 },
    });
    const session = createAgentLogSession();
    const versionTool = findMcpToolDefinition(commands, 'version');
    expect(versionTool).toBeDefined();
    if (versionTool === undefined) {
      return;
    }
    for (let index = 0; index < 5; index += 1) {
      await session.recordToolCall(versionTool, { vault }, true, { cwd: vault, env: process.env });
    }
    const rotatedPath = join(vault, ...AGENT_LOG_ROTATED_PATH.split('/'));
    expect(readFileSync(rotatedPath, 'utf8').length).toBeGreaterThan(0);
    const active = readFileSync(join(vault, ...AGENT_LOG_PATH.split('/')), 'utf8');
    expect(parseLogLines(active).length).toBeGreaterThan(0);
  });
});

it('never includes note HTML or MCP content in logged lines', async () => {
  await withVault(async (vault) => {
    await initVault({ cwd: vault });
    const session = createAgentLogSession();
    const newTool = findMcpToolDefinition(commands, 'new');
    expect(newTool).toBeDefined();
    if (newTool === undefined) {
      return;
    }
    const body = '<article><h1>Secret</h1><p>[[Link]]</p></article>';
    await session.recordToolCall(
      newTool,
      {
        titulo: 'Visible title',
        vault,
        content: body,
      },
      true,
      { cwd: vault, env: process.env },
    );
    const raw = readFileSync(join(vault, ...AGENT_LOG_PATH.split('/')), 'utf8');
    expect(raw).not.toContain('<article>');
    expect(raw).not.toContain('Secret');
    expect(raw).toContain('Visible title');
    const line = parseLogLines(raw)[0] as { refs: string[] };
    expect(line.refs).toEqual(['Visible title']);
  });
});

it('records patch_edit supplemental tools with op write', async () => {
  await withVault(async (vault) => {
    await initVault({ cwd: vault });
    const session = createAgentLogSession();
    await session.recordNamedToolCall(
      'patch_edit',
      ['Note title#body'],
      'write',
      { vault, ref: 'Note title#body' },
      true,
      { cwd: vault, env: process.env },
    );
    const lines = parseLogLines(readFileSync(join(vault, ...AGENT_LOG_PATH.split('/')), 'utf8'));
    expect(lines).toHaveLength(1);
    const line = lines[0] as Record<string, unknown>;
    expect(line.tool).toBe('patch_edit');
    expect(line.op).toBe('write');
    expect(line.refs).toEqual(['Note title#body']);
  });
});

it('classifies write vs read and skips search query refs', () => {
  const searchTool = findMcpToolDefinition(commands, 'search');
  const editTool = findMcpToolDefinition(commands, 'edit');
  expect(searchTool).toBeDefined();
  expect(editTool).toBeDefined();
  if (searchTool === undefined || editTool === undefined) {
    return;
  }
  expect(operationForTool(searchTool, { consulta: 'hidden query' })).toBe('read');
  expect(collectRefs(searchTool, { consulta: 'hidden query' })).toEqual([]);
  expect(operationForTool(editTool, { ref: 'Note A' })).toBe('write');
});

it('appendAgentLogLine writes under .gaveta only', async () => {
  await withVault(async (vault) => {
    await initVault({ cwd: vault });
    const session = createAgentLogSession();
    await appendAgentLogLine(
      vault,
      {
        ts: new Date().toISOString(),
        sessionId: session.sessionId,
        tool: 'read',
        refs: ['x'],
        op: 'read',
        ok: true,
      },
      10_000,
    );
    const logText = readFileSync(join(vault, ...AGENT_LOG_PATH.split('/')), 'utf8');
    expect(parseLogLines(logText)).toHaveLength(1);
  });
});
