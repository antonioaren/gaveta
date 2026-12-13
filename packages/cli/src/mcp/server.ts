import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CommandSpec } from '../types.ts';
import { createAgentLogSession, wrapMcpToolInvocation, type AgentLogSession } from './agent-log.ts';
import { appendMcpResourceLinks } from './enrich-response.ts';
import { invokeMcpTool } from './invoke.ts';
import { buildMcpInputSchema } from './schema.ts';
import { registerPatchEditMcpTool } from './patch-edit.ts';
import { registerGavetaMcpResources } from './resources.ts';
import { listMcpToolDefinitions } from './tool-definitions.ts';
import { cliVersion } from '../commands/version.ts';

function readMcpVaultArg(args: unknown): string | undefined {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) {
    return undefined;
  }
  const vault = (args as Record<string, unknown>).vault;
  return typeof vault === 'string' && vault.length > 0 ? vault : undefined;
}

function logStderr(message: string): void {
  process.stderr.write(`${message}\n`);
}

export interface McpServerOptions {
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly agentLogSession?: AgentLogSession;
}

export function createMcpServer(
  registry: readonly CommandSpec[],
  options: McpServerOptions = {},
): McpServer {
  const server = new McpServer({
    name: 'gaveta',
    version: cliVersion(),
  });
  const agentLogSession = options.agentLogSession ?? createAgentLogSession();
  server.server.oninitialized = () => {
    agentLogSession.setClientInfo(server.server.getClientVersion());
  };
  const resourceContext = {
    cwd: options.cwd ?? process.cwd(),
    env: options.env ?? process.env,
  };
  registerGavetaMcpResources(server, resourceContext);
  registerPatchEditMcpTool(server, resourceContext, agentLogSession);
  for (const tool of listMcpToolDefinitions(registry)) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: buildMcpInputSchema(tool.spec, tool.subcommand),
      },
      async (args) => {
        const invokeContext = {
          cwd: resourceContext.cwd,
          env: resourceContext.env,
        };
        const recordArgs = isRecord(args) ? args : {};
        const result = await wrapMcpToolInvocation(
          agentLogSession,
          tool,
          recordArgs,
          invokeContext,
          () =>
            invokeMcpTool(tool, args, {
              cwd: resourceContext.cwd,
              env: resourceContext.env,
            }),
        );
        if (result.stderr.length > 0) {
          logStderr(result.stderr.trimEnd());
        }
        const text = result.stdout.length > 0 ? result.stdout : result.stderr;
        const resourceLinks =
          result.exitCode === 0 && result.stdout.length > 0
            ? await appendMcpResourceLinks(
                tool.name,
                result.exitCode,
                result.stdout,
                resourceContext,
                readMcpVaultArg(args),
              )
            : [];
        return {
          content: [{ type: 'text', text }, ...resourceLinks],
          isError: result.exitCode !== 0,
        };
      },
    );
  }
  return server;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function runMcpStdioServer(registry: readonly CommandSpec[]): Promise<void> {
  const agentLogSession = createAgentLogSession();
  const server = createMcpServer(registry, {
    cwd: process.cwd(),
    env: process.env,
    agentLogSession,
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
