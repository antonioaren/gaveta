import http from 'node:http';
import { expect, it, vi } from 'vitest';
import { createAgentLogSession } from './agent-log.ts';
import {
  createAgentServeBridge,
  isLoopbackServeUrl,
  readAgentServeBridgeEnv,
} from './agent-serve-bridge.ts';

it('accepts loopback serve URLs only', () => {
  expect(isLoopbackServeUrl('http://127.0.0.1:3847')).toBe(true);
  expect(isLoopbackServeUrl('http://localhost:3847/')).toBe(true);
  expect(isLoopbackServeUrl('http://[::1]:3847')).toBe(true);
  expect(isLoopbackServeUrl('https://127.0.0.1:3847')).toBe(false);
  expect(isLoopbackServeUrl('http://192.168.1.1:3847')).toBe(false);
  expect(isLoopbackServeUrl('http://evil.com')).toBe(false);
  expect(isLoopbackServeUrl('not-a-url')).toBe(false);
});

it('returns undefined config when serve bridge env is incomplete', () => {
  expect(readAgentServeBridgeEnv({})).toBeUndefined();
  expect(readAgentServeBridgeEnv({ GAVETA_SERVE_URL: 'http://127.0.0.1:1' })).toBeUndefined();
  expect(
    readAgentServeBridgeEnv({
      GAVETA_SERVE_URL: 'http://127.0.0.1:3847',
      GAVETA_SERVE_TOKEN: 'tok',
    }),
  ).toEqual({
    baseUrl: 'http://127.0.0.1:3847',
    token: 'tok',
  });
});

it('strips trailing slashes from GAVETA_SERVE_URL without regex', () => {
  expect(
    readAgentServeBridgeEnv({
      GAVETA_SERVE_URL: 'http://127.0.0.1:3847////',
      GAVETA_SERVE_TOKEN: 'tok',
    }),
  ).toEqual({
    baseUrl: 'http://127.0.0.1:3847',
    token: 'tok',
  });
});

it('ignores non-loopback GAVETA_SERVE_URL', () => {
  expect(
    readAgentServeBridgeEnv({
      GAVETA_SERVE_URL: 'http://10.0.0.5:3847',
      GAVETA_SERVE_TOKEN: 'tok',
    }),
  ).toBeUndefined();
});

it('swallows HTTP failures when notifying the serve bridge', async () => {
  const server = http.createServer((_request, response) => {
    response.writeHead(500);
    response.end();
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve();
    });
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('expected bound port');
  }
  const session = createAgentLogSession();
  const bridge = createAgentServeBridge(session, {
    GAVETA_SERVE_URL: `http://127.0.0.1:${String(address.port)}`,
    GAVETA_SERVE_TOKEN: 'bridge-token',
  });
  await expect(
    bridge.notifyToolCall({
      tool: 'read',
      op: 'read',
      refs: ['Alpha'],
      ok: true,
    }),
  ).resolves.toBeUndefined();
  await bridge.stop();
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });
});

it('posts session and tool payloads when the bridge is enabled', async () => {
  const seen: { method: string; path: string; body: string }[] = [];
  const server = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    request.on('end', () => {
      seen.push({
        method: request.method ?? '',
        path: request.url ?? '',
        body: Buffer.concat(chunks).toString('utf8'),
      });
      response.writeHead(204);
      response.end();
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve();
    });
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('expected bound port');
  }
  const session = createAgentLogSession();
  const bridge = createAgentServeBridge(session, {
    GAVETA_SERVE_URL: `http://127.0.0.1:${String(address.port)}`,
    GAVETA_SERVE_TOKEN: 'bridge-token',
  });
  vi.useFakeTimers();
  bridge.onClientInfo({ name: 'cursor', version: '1.0.0' });
  await bridge.start();
  await bridge.notifyToolCall({
    tool: 'patch_edit',
    op: 'write',
    refs: ['Nota X'],
    ok: true,
  });
  await bridge.stop();
  vi.useRealTimers();
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });

  expect(seen.some((item) => item.method === 'POST' && item.path === '/api/agent/session')).toBe(
    true,
  );
  const sessionPost = seen.find((item) => item.path === '/api/agent/session');
  expect(sessionPost?.body).toContain(session.sessionId);
  expect(sessionPost?.body).toContain('cursor');
  const toolPost = seen.find((item) => item.path === '/api/agent/tool');
  expect(toolPost?.body).toContain('patch_edit');
  expect(toolPost?.body).not.toContain('after');
});
