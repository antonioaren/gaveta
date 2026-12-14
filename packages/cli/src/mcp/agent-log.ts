import { randomUUID } from 'node:crypto';
import { appendFile, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  AGENT_LOG_PATH,
  AGENT_LOG_ROTATED_PATH,
  discoverVault,
  readVaultConfig,
  resolveAgentLogSettings,
  resolveInsideVault,
} from '@gaveta/core';
import type { Implementation } from '@modelcontextprotocol/sdk/types.js';
import type { CommandSpec, CommandSubSpec } from '../types.ts';
import { mcpArgKey } from './arg-keys.ts';
import type { AgentServeBridge } from './agent-serve-bridge.ts';
import { invokeMcpTool } from './invoke.ts';
import type { McpToolDefinition } from './tool-definitions.ts';

export interface AgentLogLine {
  readonly ts: string;
  readonly sessionId: string;
  readonly clientName?: string;
  readonly clientVersion?: string;
  readonly tool: string;
  readonly refs: readonly string[];
  readonly op: 'read' | 'write';
  readonly ok: boolean;
}

export interface AgentLogSession {
  readonly sessionId: string;
  setClientInfo(client: Implementation | undefined): void;
  recordToolCall(
    tool: McpToolDefinition,
    args: Record<string, unknown>,
    ok: boolean,
    ctx: AgentLogContext,
  ): Promise<void>;
  recordNamedToolCall(
    toolName: string,
    refs: readonly string[],
    op: 'read' | 'write',
    args: Record<string, unknown>,
    ok: boolean,
    ctx: AgentLogContext,
  ): Promise<void>;
}

export interface AgentLogContext {
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
}

const REF_ARG_BLOCKLIST = new Set(['consulta', 'texto', 'task-id', 'text', 'content', 'from']);

const WRITE_ROOT_COMMANDS = new Set([
  'init',
  'adopt',
  'new',
  'edit',
  'mv',
  'rm',
  'mkdir',
  'meta',
  'import',
  'reindex',
  'update',
  'link',
]);

const WRITE_TOOL_NAMES = new Set([
  'todo_add',
  'todo_check',
  'todo_uncheck',
  'mv_folder',
  'rm_folder',
  'skill_install',
]);

export function createAgentLogSession(): AgentLogSession {
  const sessionId = randomUUID();
  let clientName: string | undefined;
  let clientVersion: string | undefined;
  return {
    sessionId,
    setClientInfo(client) {
      if (client === undefined) {
        return;
      }
      if (typeof client.name === 'string' && client.name.length > 0) {
        clientName = client.name;
      }
      if (typeof client.version === 'string' && client.version.length > 0) {
        clientVersion = client.version;
      }
    },
    async recordToolCall(tool, args, ok, ctx) {
      await writeAgentLogLine(
        {
          sessionId,
          clientName,
          clientVersion,
          tool: tool.name,
          refs: collectRefs(tool, args),
          op: operationForTool(tool, args),
          ok,
        },
        args,
        ctx,
      );
    },
    async recordNamedToolCall(toolName, refs, op, args, ok, ctx) {
      await writeAgentLogLine(
        {
          sessionId,
          clientName,
          clientVersion,
          tool: toolName,
          refs,
          op,
          ok,
        },
        args,
        ctx,
      );
    },
  };
}

async function writeAgentLogLine(
  fields: {
    readonly sessionId: string;
    readonly clientName: string | undefined;
    readonly clientVersion: string | undefined;
    readonly tool: string;
    readonly refs: readonly string[];
    readonly op: 'read' | 'write';
    readonly ok: boolean;
  },
  args: Record<string, unknown>,
  ctx: AgentLogContext,
): Promise<void> {
  try {
    const vaultRoot = await resolveVaultRootForLog(args, ctx);
    if (vaultRoot === undefined) {
      return;
    }
    const config = await readVaultConfig(vaultRoot);
    const settings = resolveAgentLogSettings(config);
    if (!settings.enabled) {
      return;
    }
    const line: AgentLogLine = {
      ts: new Date().toISOString(),
      sessionId: fields.sessionId,
      tool: fields.tool,
      refs: fields.refs,
      op: fields.op,
      ok: fields.ok,
      ...(fields.clientName === undefined ? {} : { clientName: fields.clientName }),
      ...(fields.clientVersion === undefined ? {} : { clientVersion: fields.clientVersion }),
    };
    await appendAgentLogLine(vaultRoot, line, settings.maxBytes);
  } catch {
    // Logging must never break MCP tool calls.
  }
}

export function deriveAgentLogMeta(
  tool: McpToolDefinition,
  args: Record<string, unknown>,
): Pick<AgentLogLine, 'refs' | 'op'> {
  return {
    refs: collectRefs(tool, args),
    op: operationForTool(tool, args),
  };
}

export async function appendAgentLogLine(
  vaultRoot: string,
  line: AgentLogLine,
  maxBytes: number,
): Promise<void> {
  const payload = `${JSON.stringify(line)}\n`;
  const logPath = await resolveInsideVault(vaultRoot, AGENT_LOG_PATH);
  const payloadBytes = Buffer.byteLength(payload, 'utf8');
  const existingSize = await activeLogSize(logPath);
  if (existingSize > 0 && existingSize + payloadBytes > maxBytes) {
    await rotateAgentLog(vaultRoot);
  }
  await appendFile(logPath, payload, { encoding: 'utf8', flag: 'a' });
}

async function activeLogSize(logPath: string): Promise<number> {
  try {
    return (await stat(logPath)).size;
  } catch (error: unknown) {
    if (hasEnoent(error)) {
      return 0;
    }
    throw error;
  }
}

async function rotateAgentLog(vaultRoot: string): Promise<void> {
  const logPath = await resolveInsideVault(vaultRoot, AGENT_LOG_PATH);
  const rotatedPath = await resolveInsideVault(vaultRoot, AGENT_LOG_ROTATED_PATH);
  await unlink(rotatedPath).catch((error: unknown) => {
    if (hasEnoent(error)) {
      return;
    }
    throw error;
  });
  await rename(logPath, rotatedPath);
}

function hasEnoent(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  return Reflect.get(error, 'code') === 'ENOENT';
}

export function operationForTool(
  tool: McpToolDefinition,
  args: Record<string, unknown>,
): 'read' | 'write' {
  if (tool.spec.name === 'mentions' && args.link !== true) {
    return 'read';
  }
  if (WRITE_TOOL_NAMES.has(tool.name)) {
    return 'write';
  }
  if (WRITE_ROOT_COMMANDS.has(tool.spec.name)) {
    return 'write';
  }
  return 'read';
}

export function collectRefs(
  tool: McpToolDefinition,
  args: Record<string, unknown>,
): readonly string[] {
  const refs: string[] = [];
  const argsList = commandArgs(tool.spec, tool.subcommand);
  for (const arg of argsList) {
    if (REF_ARG_BLOCKLIST.has(arg.name)) {
      continue;
    }
    const raw = args[mcpArgKey(arg.name)];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      refs.push(raw.trim());
    }
  }
  if (
    tool.spec.name === 'mentions' &&
    typeof args.from === 'string' &&
    args.from.trim().length > 0
  ) {
    refs.push(args.from.trim());
  }
  return refs;
}

function commandArgs(
  spec: CommandSpec,
  subcommand: CommandSubSpec | undefined,
): readonly { readonly name: string }[] {
  return subcommand?.args ?? spec.args ?? [];
}

async function resolveVaultRootForLog(
  args: Record<string, unknown>,
  ctx: AgentLogContext,
): Promise<string | undefined> {
  const vaultArg = args.vault;
  if (typeof vaultArg === 'string' && vaultArg.trim().length > 0) {
    return path.resolve(ctx.cwd, vaultArg.trim());
  }
  try {
    const located = await discoverVault({ cwd: ctx.cwd, env: ctx.env });
    return located.root;
  } catch {
    return undefined;
  }
}

export type McpToolHandlerResult = Awaited<ReturnType<typeof invokeMcpTool>>;

export function wrapMcpToolInvocation(
  session: AgentLogSession,
  tool: McpToolDefinition,
  args: Record<string, unknown>,
  ctx: AgentLogContext,
  invoke: () => Promise<McpToolHandlerResult>,
  serveBridge?: AgentServeBridge,
): Promise<McpToolHandlerResult> {
  return invoke()
    .then(async (result) => {
      const ok = result.exitCode === 0;
      await session.recordToolCall(tool, args, ok, ctx);
      await notifyServeBridge(serveBridge, tool, args, ok);
      return result;
    })
    .catch(async (error: unknown) => {
      await session.recordToolCall(tool, args, false, ctx);
      await notifyServeBridge(serveBridge, tool, args, false);
      throw error;
    });
}

async function notifyServeBridge(
  serveBridge: AgentServeBridge | undefined,
  tool: McpToolDefinition,
  args: Record<string, unknown>,
  ok: boolean,
): Promise<void> {
  if (serveBridge === undefined) {
    return;
  }
  const meta = deriveAgentLogMeta(tool, args);
  await serveBridge.notifyToolCall({
    tool: tool.name,
    op: meta.op,
    refs: meta.refs,
    ok,
  });
}
