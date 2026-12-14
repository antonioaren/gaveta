import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { vaultPath } from '@gaveta/fixtures';
import { createSessionToken, createGavetaServer } from '@gaveta/server';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import WebSocket from 'ws';
import { expect, it } from 'vitest';
import { createAgentLogSession } from './agent-log.ts';
import { createAgentServeBridge } from './agent-serve-bridge.ts';
import { attachAgentServeBridgeStdioLifecycle, createMcpServer } from './server.ts';
import { commands } from '../registry.ts';

const GAVETA_WS_PATH = '/api/ws';
const EMPTY_FIXTURE = vaultPath('empty');

function wsMessageText(data: WebSocket.RawData): string {
  if (typeof data === 'string') {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return data.toString('utf8');
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8');
  }
  return Buffer.from(data).toString('utf8');
}

async function withVaultCopy(run: (vaultRoot: string) => Promise<void>): Promise<void> {
  const parent = await mkdtemp(join(tmpdir(), 'gaveta-mcp-shutdown-'));
  const vaultRoot = join(parent, 'vault');
  try {
    await cp(EMPTY_FIXTURE, vaultRoot, { recursive: true });
    await run(vaultRoot);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
}

function connectWs(port: number, token: string): Promise<WebSocket> {
  const origin = `http://127.0.0.1:${String(port)}`;
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${String(port)}${GAVETA_WS_PATH}`, {
      headers: {
        host: `127.0.0.1:${String(port)}`,
        origin,
      },
    });
    socket.once('open', () => {
      socket.send(JSON.stringify({ type: 'auth', token }));
      resolve(socket);
    });
    socket.once('error', reject);
  });
}

function waitForWsAuth(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('message', (data) => {
      const parsed = JSON.parse(wsMessageText(data)) as { type: string };
      if (parsed.type === 'auth:ok') {
        resolve();
      } else {
        reject(new Error('expected auth:ok'));
      }
    });
    socket.once('error', reject);
  });
}

it('stops the serve bridge once when stdin closes', async () => {
  await withVaultCopy(async (vaultRoot) => {
    const token = createSessionToken();
    const gavetaServer = createGavetaServer({ vaultRoot, port: 0, token });
    const address = await gavetaServer.listen();
    const socket = await connectWs(address.port, token);
    await waitForWsAuth(socket);

    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const transport = new StdioServerTransport(stdin, stdout);
    const agentLogSession = createAgentLogSession();
    const agentServeBridge = createAgentServeBridge(agentLogSession, {
      GAVETA_SERVE_URL: `http://127.0.0.1:${String(address.port)}`,
      GAVETA_SERVE_TOKEN: token,
    });
    const server = createMcpServer(commands, {
      agentLogSession,
      agentServeBridge,
      env: {
        GAVETA_SERVE_URL: `http://127.0.0.1:${String(address.port)}`,
        GAVETA_SERVE_TOKEN: token,
      },
    });
    await server.connect(transport);
    const lifecycle = attachAgentServeBridgeStdioLifecycle({
      bridge: agentServeBridge,
      protocol: server.server,
      transport,
      stdin,
    });

    agentServeBridge.onClientInfo({ name: 'shutdown-test', version: '1.0.0' });
    await agentServeBridge.start();

    let disconnectCount = 0;
    const disconnected = new Promise<{ type: string }>((resolve) => {
      socket.on('message', (data) => {
        const parsed = JSON.parse(wsMessageText(data)) as { type: string; sessionId?: string };
        if (
          parsed.type === 'agent:disconnected' &&
          parsed.sessionId === agentLogSession.sessionId
        ) {
          disconnectCount += 1;
          resolve(parsed);
        }
      });
    });

    const closed = lifecycle.waitUntilClosed();
    stdin.end();
    const event = await disconnected;
    await closed;

    expect(event.type).toBe('agent:disconnected');

    await agentServeBridge.stop();
    await agentServeBridge.stop();
    expect(disconnectCount).toBe(1);

    lifecycle.dispose();
    socket.close();
    await gavetaServer.close();
  });
});
