import { expect, it } from 'vitest';
import {
  GAVETA_SERVE_DEFAULT_PORT,
  GAVETA_SERVE_HOST,
  GAVETA_TOKEN_HEADER,
  createGavetaServer,
} from './index.ts';
import { expectedOrigin } from './auth.ts';
import { withVaultCopy } from './test-helpers.ts';

const port = GAVETA_SERVE_DEFAULT_PORT;
const hostHeader = `${GAVETA_SERVE_HOST}:${String(port)}`;

function authHeaders(token: string): Record<string, string> {
  return {
    host: hostHeader,
    [GAVETA_TOKEN_HEADER]: token,
  };
}

it('requires the session token on agent routes', async () => {
  await withVaultCopy(async (vaultRoot) => {
    const token = 'agent-token';
    const server = createGavetaServer({ vaultRoot, port, token });
    const response = await server.app.inject({
      method: 'POST',
      url: '/api/agent/session',
      headers: {
        host: hostHeader,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ sessionId: 'sess' }),
    });
    expect(response.statusCode).toBe(401);
    await server.close();
  });
});

it('rejects a wrong Origin on agent routes', async () => {
  await withVaultCopy(async (vaultRoot) => {
    const token = 'agent-origin-token';
    const server = createGavetaServer({ vaultRoot, port, token });
    const response = await server.app.inject({
      method: 'POST',
      url: '/api/agent/session',
      headers: {
        ...authHeaders(token),
        origin: 'http://evil.test',
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ sessionId: 'sess' }),
    });
    expect(response.statusCode).toBe(403);
    await server.close();
  });
});

it('rejects a wrong Host header on agent routes', async () => {
  await withVaultCopy(async (vaultRoot) => {
    const token = 'agent-host-token';
    const server = createGavetaServer({ vaultRoot, port, token });
    const response = await server.app.inject({
      method: 'POST',
      url: '/api/agent/session',
      headers: {
        host: 'localhost:9999',
        [GAVETA_TOKEN_HEADER]: token,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ sessionId: 'sess' }),
    });
    expect(response.statusCode).toBe(403);
    await server.close();
  });
});

it('accepts agent session and tool calls with a valid token and origin', async () => {
  await withVaultCopy(async (vaultRoot) => {
    const token = 'agent-ok-token';
    const server = createGavetaServer({ vaultRoot, port, token });
    const origin = expectedOrigin(port);
    const session = await server.app.inject({
      method: 'POST',
      url: '/api/agent/session',
      headers: {
        ...authHeaders(token),
        origin,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ sessionId: 'sess-ok', clientName: 'cursor' }),
    });
    expect(session.statusCode).toBe(200);
    const tool = await server.app.inject({
      method: 'POST',
      url: '/api/agent/tool',
      headers: {
        ...authHeaders(token),
        origin,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        sessionId: 'sess-ok',
        tool: 'patch_edit',
        op: 'write',
        refs: ['Nota X'],
        ok: true,
      }),
    });
    expect(tool.statusCode).toBe(200);
    await server.close();
  });
});
