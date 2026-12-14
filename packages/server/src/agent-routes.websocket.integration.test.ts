import { expect, it } from 'vitest';
import WebSocket from 'ws';
import { createSessionToken, expectedOrigin } from './auth.ts';
import { GAVETA_TOKEN_HEADER, createGavetaServer } from './index.ts';
import { GAVETA_WS_PATH } from './constants.ts';
import { requestLocal } from './http-test.ts';
import { withVaultCopy } from './test-helpers.ts';
import type { VaultAgentEvent } from './vault-events.ts';
import { wsMessageText } from './ws-message.ts';

function waitForMessage(socket: WebSocket): Promise<string> {
  return new Promise((resolve, reject) => {
    socket.once('message', (data) => {
      resolve(wsMessageText(data));
    });
    socket.once('error', reject);
    socket.once('close', () => {
      reject(new Error('socket closed before message'));
    });
  });
}

function connectWs(port: number, origin: string, token: string): Promise<WebSocket> {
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

it('broadcasts agent:tool after patch_edit is reported through the bridge', async () => {
  await withVaultCopy(async (vaultRoot) => {
    const token = createSessionToken();
    const server = createGavetaServer({ vaultRoot, port: 0, token });
    const address = await server.listen();
    const origin = expectedOrigin(address.port);
    const socket = await connectWs(address.port, origin, token);
    const authOk = await waitForMessage(socket);
    expect(JSON.parse(authOk)).toEqual({ type: 'auth:ok' });

    const agentTool = new Promise<VaultAgentEvent>((resolve) => {
      socket.on('message', (data) => {
        const parsed = JSON.parse(wsMessageText(data)) as VaultAgentEvent;
        if (parsed.type === 'agent:tool' && parsed.tool === 'patch_edit') {
          resolve(parsed);
        }
      });
    });

    const sessionId = 'mcp-session-integration';
    const register = await requestLocal(
      address.port,
      '/api/agent/session',
      {
        [GAVETA_TOKEN_HEADER]: token,
        host: `127.0.0.1:${String(address.port)}`,
        'content-type': 'application/json',
      },
      'POST',
      JSON.stringify({ sessionId, clientName: 'gaveta-e2e' }),
    );
    expect(register.status).toBe(200);

    const notify = await requestLocal(
      address.port,
      '/api/agent/tool',
      {
        [GAVETA_TOKEN_HEADER]: token,
        host: `127.0.0.1:${String(address.port)}`,
        'content-type': 'application/json',
      },
      'POST',
      JSON.stringify({
        sessionId,
        tool: 'patch_edit',
        op: 'write',
        refs: ['Nota X'],
        ok: true,
      }),
    );
    expect(notify.status).toBe(200);

    const event = await agentTool;
    expect(event.sessionId).toBe(sessionId);
    expect(event.tool).toBe('patch_edit');
    expect(event.op).toBe('write');
    expect(event.refs).toEqual(['Nota X']);
    expect(event.ok).toBe(true);
    socket.close();
    await server.close();
  });
});
