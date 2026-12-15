import websocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { RawData } from 'ws';
import { formatMessage, type Locale, type MessageKey } from '@gaveta/i18n';
import { tokensMatch } from './auth.ts';
import {
  GAVETA_WS_PATH,
  WS_AUTH_TIMEOUT_MS,
  WS_MAX_CONNECTIONS,
  WS_MAX_MESSAGE_BYTES,
  WS_MAX_PENDING_CONNECTIONS,
} from './constants.ts';
import { localeFromRequestHeaders } from './http-error.ts';
import type { VaultAgentEvent, VaultEventBus, VaultNoteEvent } from './vault-events.ts';
import { rawDataByteLength } from './ws-bytes.ts';
import { wsMessageText } from './ws-message.ts';

const AUTH_MESSAGE = 'auth';
const AUTH_OK = 'auth:ok';
const ERROR_MESSAGE = 'error';

interface ClientAuthMessage {
  readonly type: typeof AUTH_MESSAGE;
  readonly token: string;
}

/** Minimal `ws` surface used by Fastify's websocket handler (not always typed as `WebSocket`). */
interface VaultWsSocket {
  readonly readyState: number;
  readonly OPEN: number;
  send(data: string): void;
  close(code: number, reason: string): void;
  on(event: 'close' | 'error', listener: () => void): void;
  on(event: 'message', listener: (raw: RawData) => void): void;
}

export async function registerVaultWebSocket(
  app: FastifyInstance,
  token: string,
  bus: VaultEventBus,
  authTimeoutMs: number = WS_AUTH_TIMEOUT_MS,
): Promise<void> {
  await app.register(websocket, {
    options: { maxPayload: WS_MAX_MESSAGE_BYTES },
  });
  let authenticatedConnections = 0;
  let pendingConnections = 0;

  app.get(GAVETA_WS_PATH, { websocket: true }, (socket, request) => {
    const locale = localeFromRequestHeaders(request.headers);

    if (pendingConnections >= WS_MAX_PENDING_CONNECTIONS) {
      const message = wsText('server.ws.too_many_live_connections', locale);
      sendError(socket, 'E_ARG_INVALID', message);
      socket.close(1013, message);
      return;
    }
    pendingConnections += 1;
    let authed = false;
    let unsubscribeNote: (() => void) | null = null;
    let unsubscribeAgent: (() => void) | null = null;
    const authTimer = setTimeout(() => {
      if (!authed) {
        const message = wsText('server.ws.auth_required', locale);
        sendError(socket, 'E_AUTH_REQUIRED', message);
        socket.close(4401, message);
      }
    }, authTimeoutMs);

    const cleanup = (): void => {
      clearTimeout(authTimer);
      if (unsubscribeNote !== null) {
        unsubscribeNote();
        unsubscribeNote = null;
      }
      if (unsubscribeAgent !== null) {
        unsubscribeAgent();
        unsubscribeAgent = null;
      }
      if (authed) {
        authenticatedConnections = Math.max(0, authenticatedConnections - 1);
        authed = false;
      } else {
        pendingConnections = Math.max(0, pendingConnections - 1);
      }
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);

    socket.on('message', (raw: RawData) => {
      if (rawDataByteLength(raw) > WS_MAX_MESSAGE_BYTES) {
        const message = wsText('server.ws.message_too_large', locale);
        sendError(socket, 'E_ARG_INVALID', message);
        socket.close(1009, message);
        return;
      }
      const text = wsMessageText(raw);
      if (!authed) {
        const message = parseAuthMessage(text);
        if (message === null || !tokensMatch(message.token, token)) {
          const authMessage = wsText('server.ws.auth_required', locale);
          sendError(socket, 'E_AUTH_REQUIRED', authMessage);
          socket.close(4401, authMessage);
          return;
        }
        if (authenticatedConnections >= WS_MAX_CONNECTIONS) {
          const tooMany = wsText('server.ws.too_many_live_connections', locale);
          sendError(socket, 'E_ARG_INVALID', tooMany);
          socket.close(1013, tooMany);
          return;
        }
        pendingConnections = Math.max(0, pendingConnections - 1);
        authed = true;
        authenticatedConnections += 1;
        clearTimeout(authTimer);
        socket.send(JSON.stringify({ type: AUTH_OK }));
        unsubscribeNote = bus.onNote((event) => {
          sendBusEvent(socket, event);
        });
        unsubscribeAgent = bus.onAgent((event) => {
          sendBusEvent(socket, event);
        });
        return;
      }
      const onlyAuth = wsText('server.ws.only_auth_message', locale);
      sendError(socket, 'E_ARG_INVALID', onlyAuth);
    });
  });
}

function wsText(key: MessageKey, locale: Locale): string {
  return formatMessage(key, locale);
}

function sendBusEvent(socket: VaultWsSocket, event: VaultNoteEvent | VaultAgentEvent): void {
  const payload = JSON.stringify(event);
  if (Buffer.byteLength(payload, 'utf8') > WS_MAX_MESSAGE_BYTES) {
    return;
  }
  if (socket.readyState === socket.OPEN) {
    socket.send(payload);
  }
}

function sendError(socket: VaultWsSocket, code: string, message: string): void {
  if (socket.readyState !== socket.OPEN) {
    return;
  }
  const payload = JSON.stringify({ type: ERROR_MESSAGE, code, message });
  if (Buffer.byteLength(payload, 'utf8') > WS_MAX_MESSAGE_BYTES) {
    return;
  }
  socket.send(payload);
}

function parseAuthMessage(text: string): ClientAuthMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (record.type !== AUTH_MESSAGE || typeof record.token !== 'string') {
    return null;
  }
  if (record.token.length === 0 || record.token.length > 512) {
    return null;
  }
  return { type: AUTH_MESSAGE, token: record.token };
}

export function readWebSocketTokenFromMessage(text: string, expected: string): boolean {
  const message = parseAuthMessage(text);
  if (message === null) {
    return false;
  }
  return tokensMatch(message.token, expected);
}
