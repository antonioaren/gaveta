import { GavetaError } from '@gaveta/core';
import type { FastifyInstance } from 'fastify';
import { apiSuccess } from './envelope.ts';
import { AGENT_SESSION_SWEEP_MS, AGENT_SESSION_TTL_MS } from './constants.ts';
import type { VaultAgentEvent, VaultEventBus } from './vault-events.ts';

export interface AgentSessionRegistryOptions {
  readonly ttlMs?: number;
  readonly sweepMs?: number;
}

interface AgentSessionRecord {
  readonly sessionId: string;
  clientName: string | undefined;
  lastSeen: number;
}

export class AgentSessionRegistry {
  private readonly sessions = new Map<string, AgentSessionRecord>();
  private readonly ttlMs: number;
  private readonly sweepTimer: NodeJS.Timeout;

  private readonly bus: VaultEventBus;

  constructor(bus: VaultEventBus, options: AgentSessionRegistryOptions = {}) {
    this.bus = bus;
    this.ttlMs = options.ttlMs ?? AGENT_SESSION_TTL_MS;
    const sweepMs = options.sweepMs ?? AGENT_SESSION_SWEEP_MS;
    this.sweepTimer = setInterval(() => {
      this.expireIdleSessions();
    }, sweepMs);
    this.sweepTimer.unref();
  }

  touch(sessionId: string, clientName: string | undefined): void {
    const existing = this.sessions.get(sessionId);
    if (existing === undefined) {
      this.sessions.set(sessionId, {
        sessionId,
        clientName,
        lastSeen: Date.now(),
      });
      this.emit({
        type: 'agent:connected',
        sessionId,
        ...(clientName === undefined ? {} : { clientName }),
      });
      return;
    }
    existing.lastSeen = Date.now();
    if (clientName !== undefined) {
      existing.clientName = clientName;
    }
  }

  disconnect(sessionId: string): void {
    if (!this.sessions.delete(sessionId)) {
      return;
    }
    this.emit({ type: 'agent:disconnected', sessionId });
  }

  recordTool(payload: AgentToolPayload): void {
    if (!this.sessions.has(payload.sessionId)) {
      throw new GavetaError('E_ARG_INVALID');
    }
    const session = this.sessions.get(payload.sessionId);
    this.touch(payload.sessionId, session?.clientName);
    this.emit({
      type: 'agent:tool',
      sessionId: payload.sessionId,
      tool: payload.tool,
      op: payload.op,
      refs: payload.refs,
      ok: payload.ok,
      ...(session?.clientName === undefined ? {} : { clientName: session.clientName }),
    });
  }

  close(): void {
    clearInterval(this.sweepTimer);
    for (const sessionId of [...this.sessions.keys()]) {
      this.disconnect(sessionId);
    }
  }

  private expireIdleSessions(): void {
    const now = Date.now();
    for (const [sessionId, record] of this.sessions) {
      if (now - record.lastSeen > this.ttlMs) {
        this.disconnect(sessionId);
      }
    }
  }

  private emit(event: VaultAgentEvent): void {
    this.bus.emitAgent(event);
  }
}

export interface AgentToolPayload {
  readonly sessionId: string;
  readonly tool: string;
  readonly op: 'read' | 'write';
  readonly refs: readonly string[];
  readonly ok: boolean;
}

export interface RegisterAgentRoutesOptions {
  readonly registry: AgentSessionRegistry;
}

export function registerAgentRoutes(
  app: FastifyInstance,
  _options: RegisterAgentRoutesOptions,
): void {
  const { registry } = _options;

  app.post('/api/agent/session', async (request, reply) => {
    const body = readAgentSessionBody(request.body);
    registry.touch(body.sessionId, body.clientName);
    return reply.send(apiSuccess({ sessionId: body.sessionId }));
  });

  app.delete('/api/agent/session', async (request, reply) => {
    const body = readAgentSessionBody(request.body);
    registry.disconnect(body.sessionId);
    return reply.send(apiSuccess({ sessionId: body.sessionId }));
  });

  app.post('/api/agent/tool', async (request, reply) => {
    const body = readAgentToolBody(request.body);
    registry.recordTool(body);
    return reply.send(apiSuccess({ sessionId: body.sessionId, tool: body.tool }));
  });
}

function readAgentSessionBody(body: unknown): { sessionId: string; clientName?: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const record = body as Record<string, unknown>;
  const sessionId = readSessionId(record.sessionId);
  let clientName: string | undefined;
  if (record.clientName !== undefined) {
    if (typeof record.clientName !== 'string') {
      throw new GavetaError('E_ARG_INVALID');
    }
    const trimmed = record.clientName.trim();
    if (trimmed.length === 0 || trimmed.length > 256) {
      throw new GavetaError('E_ARG_INVALID');
    }
    clientName = trimmed;
  }
  return clientName === undefined ? { sessionId } : { sessionId, clientName };
}

function readAgentToolBody(body: unknown): AgentToolPayload {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const record = body as Record<string, unknown>;
  const sessionId = readSessionId(record.sessionId);
  const tool = record.tool;
  if (typeof tool !== 'string' || tool.trim().length === 0 || tool.length > 128) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const op = record.op;
  if (op !== 'read' && op !== 'write') {
    throw new GavetaError('E_ARG_INVALID');
  }
  const refs = readRefs(record.refs);
  const ok = record.ok;
  if (typeof ok !== 'boolean') {
    throw new GavetaError('E_ARG_INVALID');
  }
  return {
    sessionId,
    tool: tool.trim(),
    op,
    refs,
    ok,
  };
}

function readSessionId(value: unknown): string {
  if (typeof value !== 'string') {
    throw new GavetaError('E_ARG_INVALID');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 128) {
    throw new GavetaError('E_ARG_INVALID');
  }
  return trimmed;
}

function readRefs(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const refs: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new GavetaError('E_ARG_INVALID');
    }
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > 512) {
      throw new GavetaError('E_ARG_INVALID');
    }
    refs.push(trimmed);
  }
  return refs;
}
