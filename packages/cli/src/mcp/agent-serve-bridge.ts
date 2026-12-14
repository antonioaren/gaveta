import http from 'node:http';
import { GAVETA_TOKEN_HEADER } from '@gaveta/server';
import type { Implementation } from '@modelcontextprotocol/sdk/types.js';
import type { AgentLogLine, AgentLogSession } from './agent-log.ts';

export const GAVETA_SERVE_URL_ENV = 'GAVETA_SERVE_URL';
export const GAVETA_SERVE_TOKEN_ENV = 'GAVETA_SERVE_TOKEN';

/** Heartbeat interval for POST /api/agent/session while MCP is running. */
export const AGENT_SERVE_HEARTBEAT_MS = 20_000;

export interface AgentServeBridgeConfig {
  readonly baseUrl: string;
  readonly token: string;
}

export interface AgentServeToolNotification {
  readonly tool: string;
  readonly op: AgentLogLine['op'];
  readonly refs: readonly string[];
  readonly ok: boolean;
}

export interface AgentServeBridge {
  start(): Promise<void>;
  stop(): Promise<void>;
  onClientInfo(client: Implementation | undefined): void;
  notifyToolCall(payload: AgentServeToolNotification): Promise<void>;
}

interface ParsedServeEndpoint {
  readonly hostname: string;
  readonly port: number;
}

export function isLoopbackServeUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:') {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === '127.0.0.1' || host === 'localhost') {
    return true;
  }
  if (host === '::1' || host === '[::1]') {
    return true;
  }
  return false;
}

function stripTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url.charAt(end - 1) === '/') {
    end -= 1;
  }
  return url.slice(0, end);
}

export function readAgentServeBridgeEnv(
  env: NodeJS.ProcessEnv,
): AgentServeBridgeConfig | undefined {
  const rawUrl = env[GAVETA_SERVE_URL_ENV];
  const token = env[GAVETA_SERVE_TOKEN_ENV];
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return undefined;
  }
  if (typeof token !== 'string' || token.length === 0) {
    return undefined;
  }
  const baseUrl = stripTrailingSlashes(rawUrl.trim());
  if (!isLoopbackServeUrl(baseUrl)) {
    return undefined;
  }
  return { baseUrl, token };
}

export function createAgentServeBridge(
  session: AgentLogSession,
  env: NodeJS.ProcessEnv,
): AgentServeBridge {
  const config = readAgentServeBridgeEnv(env);
  if (config === undefined) {
    return noopAgentServeBridge();
  }
  return new LoopbackAgentServeBridge(session, config);
}

function noopAgentServeBridge(): AgentServeBridge {
  return {
    async start(): Promise<void> {
      return Promise.resolve();
    },
    async stop(): Promise<void> {
      return Promise.resolve();
    },
    onClientInfo(): void {
      return;
    },
    async notifyToolCall(): Promise<void> {
      return Promise.resolve();
    },
  };
}

class LoopbackAgentServeBridge implements AgentServeBridge {
  private readonly session: AgentLogSession;
  private readonly config: AgentServeBridgeConfig;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private clientName: string | undefined;
  private stopped = false;
  private stopPromise: Promise<void> | null = null;

  constructor(session: AgentLogSession, config: AgentServeBridgeConfig) {
    this.session = session;
    this.config = config;
  }

  async start(): Promise<void> {
    this.stopped = false;
    await this.postSession();
    this.heartbeatTimer = setInterval(() => {
      void this.postSession();
    }, AGENT_SERVE_HEARTBEAT_MS);
    this.heartbeatTimer.unref();
  }

  async stop(): Promise<void> {
    if (this.stopPromise !== null) {
      return this.stopPromise;
    }
    this.stopPromise = this.runStop();
    return this.stopPromise;
  }

  private async runStop(): Promise<void> {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    await this.deleteSession();
  }

  onClientInfo(client: Implementation | undefined): void {
    if (client === undefined) {
      return;
    }
    if (typeof client.name === 'string' && client.name.length > 0) {
      this.clientName = client.name;
    }
  }

  async notifyToolCall(payload: AgentServeToolNotification): Promise<void> {
    try {
      await requestServeBridge(this.config, 'POST', '/api/agent/tool', {
        sessionId: this.session.sessionId,
        tool: payload.tool,
        op: payload.op,
        refs: payload.refs,
        ok: payload.ok,
      });
    } catch {
      // Bridge failures must never break MCP tools.
    }
  }

  private async postSession(): Promise<void> {
    if (this.stopped) {
      return;
    }
    try {
      const body: { sessionId: string; clientName?: string } = {
        sessionId: this.session.sessionId,
      };
      const name = this.clientName;
      if (name !== undefined) {
        body.clientName = name;
      }
      await requestServeBridge(this.config, 'POST', '/api/agent/session', body);
    } catch {
      // Bridge failures must never break MCP tools.
    }
  }

  private async deleteSession(): Promise<void> {
    try {
      await requestServeBridge(this.config, 'DELETE', '/api/agent/session', {
        sessionId: this.session.sessionId,
      });
    } catch {
      // Bridge failures must never break MCP tools.
    }
  }
}

function parseServeEndpoint(baseUrl: string): ParsedServeEndpoint {
  const parsed = new URL(baseUrl);
  if (!isLoopbackServeUrl(baseUrl)) {
    throw new Error('serve bridge URL must be loopback');
  }
  const port =
    parsed.port.length > 0 ? Number(parsed.port) : parsed.protocol === 'http:' ? 80 : 443;
  if (!Number.isFinite(port)) {
    throw new Error('invalid serve bridge port');
  }
  return { hostname: parsed.hostname, port };
}

async function requestServeBridge(
  config: AgentServeBridgeConfig,
  method: 'POST' | 'DELETE',
  path: string,
  body?: Record<string, unknown>,
): Promise<void> {
  const endpoint = parseServeEndpoint(config.baseUrl);
  const payload = body === undefined ? undefined : JSON.stringify(body);
  await new Promise<void>((resolve, reject) => {
    const request = http.request(
      {
        host: endpoint.hostname,
        port: endpoint.port,
        path,
        method,
        headers: {
          host: `${endpoint.hostname}:${String(endpoint.port)}`,
          [GAVETA_TOKEN_HEADER]: config.token,
          ...(payload === undefined
            ? {}
            : {
                'content-type': 'application/json',
                'content-length': String(Buffer.byteLength(payload, 'utf8')),
              }),
        },
      },
      (response) => {
        response.resume();
        response.on('end', () => {
          resolve();
        });
      },
    );
    request.on('error', reject);
    if (payload === undefined) {
      request.end();
    } else {
      request.end(payload);
    }
  });
}
