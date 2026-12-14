import type { Readable } from 'node:stream';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CommandSpec } from '../types.ts';
import { createAgentLogSession, wrapMcpToolInvocation, type AgentLogSession } from './agent-log.ts';
import { createAgentServeBridge, type AgentServeBridge } from './agent-serve-bridge.ts';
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
  readonly agentServeBridge?: AgentServeBridge;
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
  const agentServeBridge =
    options.agentServeBridge ?? createAgentServeBridge(agentLogSession, options.env ?? process.env);
  server.server.oninitialized = () => {
    const clientInfo = server.server.getClientVersion();
    agentLogSession.setClientInfo(clientInfo);
    agentServeBridge.onClientInfo(clientInfo);
    void agentServeBridge.start();
  };
  const resourceContext = {
    cwd: options.cwd ?? process.cwd(),
    env: options.env ?? process.env,
  };
  registerGavetaMcpResources(server, resourceContext);
  registerPatchEditMcpTool(server, resourceContext, agentLogSession, agentServeBridge);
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
          agentServeBridge,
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

interface McpProtocolWithOnClose {
  onclose?: () => void;
}

export interface AttachAgentServeBridgeStdioLifecycleOptions {
  readonly bridge: AgentServeBridge;
  readonly protocol: McpProtocolWithOnClose;
  readonly transport: StdioServerTransport;
  readonly stdin?: Readable;
}

export interface AgentServeBridgeStdioLifecycle {
  waitUntilClosed(): Promise<void>;
  dispose(): void;
}

/** Stop the serve bridge when stdio MCP shuts down (stdin close, transport close, or signals). */
export function attachAgentServeBridgeStdioLifecycle(
  options: AttachAgentServeBridgeStdioLifecycleOptions,
): AgentServeBridgeStdioLifecycle {
  const stdin = options.stdin ?? process.stdin;
  let bridgeStopRequested = false;
  let closed = false;

  const requestBridgeStop = (): void => {
    if (bridgeStopRequested) {
      return;
    }
    bridgeStopRequested = true;
    void options.bridge.stop();
  };

  const finishClosed = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    requestBridgeStop();
    resolveClosed();
  };

  let resolveClosed: () => void = () => undefined;
  const closedPromise = new Promise<void>((resolve) => {
    resolveClosed = resolve;
  });

  const priorProtocolClose = options.protocol.onclose;
  options.protocol.onclose = () => {
    priorProtocolClose?.();
    finishClosed();
  };

  const closeTransport = (): void => {
    void options.transport.close().catch(() => {
      // Transport may already be closed when stdin ends.
    });
  };

  const onStdinClosed = (): void => {
    closeTransport();
  };

  const onSignal = (): void => {
    closeTransport();
  };

  stdin.on('close', onStdinClosed);
  stdin.on('end', onStdinClosed);
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  return {
    waitUntilClosed: () => closedPromise,
    dispose: () => {
      stdin.off('close', onStdinClosed);
      stdin.off('end', onStdinClosed);
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
    },
  };
}

export async function runMcpStdioServer(registry: readonly CommandSpec[]): Promise<void> {
  const agentLogSession = createAgentLogSession();
  const agentServeBridge = createAgentServeBridge(agentLogSession, process.env);
  const server = createMcpServer(registry, {
    cwd: process.cwd(),
    env: process.env,
    agentLogSession,
    agentServeBridge,
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const lifecycle = attachAgentServeBridgeStdioLifecycle({
    bridge: agentServeBridge,
    protocol: server.server,
    transport,
  });
  try {
    await lifecycle.waitUntilClosed();
  } finally {
    lifecycle.dispose();
  }
}
