import { expect, it, vi } from 'vitest';
import { VaultEventBus } from './vault-events.ts';
import { AgentSessionRegistry } from './agent-routes.ts';

it('emits agent:connected once and agent:tool with metadata', () => {
  const bus = new VaultEventBus();
  const events: unknown[] = [];
  bus.onAgent((event) => {
    events.push(event);
  });
  const registry = new AgentSessionRegistry(bus, { ttlMs: 60_000, sweepMs: 60_000 });
  registry.touch('session-1', 'cursor');
  registry.recordTool({
    sessionId: 'session-1',
    tool: 'patch_edit',
    op: 'write',
    refs: ['Nota X'],
    ok: true,
  });
  registry.disconnect('session-1');
  registry.close();
  expect(events).toEqual([
    { type: 'agent:connected', sessionId: 'session-1', clientName: 'cursor' },
    {
      type: 'agent:tool',
      sessionId: 'session-1',
      clientName: 'cursor',
      tool: 'patch_edit',
      op: 'write',
      refs: ['Nota X'],
      ok: true,
    },
    { type: 'agent:disconnected', sessionId: 'session-1' },
  ]);
});

it('expires sessions without heartbeat', () => {
  vi.useFakeTimers();
  const bus = new VaultEventBus();
  const events: unknown[] = [];
  bus.onAgent((event) => {
    events.push(event);
  });
  const registry = new AgentSessionRegistry(bus, { ttlMs: 1_000, sweepMs: 500 });
  registry.touch('session-2', undefined);
  vi.advanceTimersByTime(1_500);
  registry.close();
  vi.useRealTimers();
  expect(events).toContainEqual({ type: 'agent:connected', sessionId: 'session-2' });
  expect(events).toContainEqual({ type: 'agent:disconnected', sessionId: 'session-2' });
});
