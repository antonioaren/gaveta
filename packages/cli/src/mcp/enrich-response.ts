import { discoverVault, isUlid, openVaultIndex, type VaultIndex } from '@gaveta/core';
import type { McpResourceContext } from './resources.ts';
import { buildGavetaNoteUri } from './resources.ts';

/** Maximum `resource_link` blocks appended to a single tool response (after deduplication). */
export const MCP_TOOL_RESOURCE_LINK_CAP = 64;

const MCP_RESOURCE_LINK_TOOLS = new Set(['read', 'search', 'backlinks', 'links', 'patch_edit']);

export interface NoteRefCandidate {
  readonly id: string;
  readonly title?: string | undefined;
}

export interface McpResourceLinkBlock {
  readonly type: 'resource_link';
  readonly uri: string;
  readonly name: string;
  readonly mimeType: 'application/json';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function extractNoteRefsFromSuccessEnvelope(
  toolName: string,
  envelope: unknown,
): readonly NoteRefCandidate[] {
  if (!isRecord(envelope) || envelope.ok !== true || !isRecord(envelope.data)) {
    return [];
  }
  const data = envelope.data;
  switch (toolName) {
    case 'read':
    case 'patch_edit': {
      const id = readOptionalString(data.id);
      if (id === undefined || !isUlid(id)) {
        return [];
      }
      return [{ id, title: readOptionalString(data.title) }];
    }
    case 'search': {
      const hits = data.hits;
      if (!Array.isArray(hits)) {
        return [];
      }
      const refs: NoteRefCandidate[] = [];
      for (const hit of hits) {
        if (!isRecord(hit)) {
          continue;
        }
        const id = readOptionalString(hit.id);
        if (id === undefined || !isUlid(id)) {
          continue;
        }
        refs.push({ id, title: readOptionalString(hit.title) });
      }
      return refs;
    }
    case 'backlinks': {
      const backlinks = data.backlinks;
      if (!Array.isArray(backlinks)) {
        return [];
      }
      const refs: NoteRefCandidate[] = [];
      for (const item of backlinks) {
        if (!isRecord(item)) {
          continue;
        }
        const id = readOptionalString(item.sourceId);
        if (id === undefined || !isUlid(id)) {
          continue;
        }
        refs.push({ id, title: readOptionalString(item.sourceTitle) });
      }
      return refs;
    }
    case 'links': {
      const links = data.links;
      if (!Array.isArray(links)) {
        return [];
      }
      const refs: NoteRefCandidate[] = [];
      for (const item of links) {
        if (!isRecord(item) || !isRecord(item.target)) {
          continue;
        }
        const id = readOptionalString(item.target.id);
        if (id === undefined || !isUlid(id)) {
          continue;
        }
        refs.push({ id, title: readOptionalString(item.target.title) });
      }
      return refs;
    }
    default:
      return [];
  }
}

export function noteRefsToResourceLinkBlocks(
  candidates: readonly NoteRefCandidate[],
  indexedById: ReadonlyMap<string, { readonly title: string }>,
): readonly McpResourceLinkBlock[] {
  const seen = new Set<string>();
  const blocks: McpResourceLinkBlock[] = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.id)) {
      continue;
    }
    const row = indexedById.get(candidate.id);
    if (row === undefined) {
      continue;
    }
    seen.add(candidate.id);
    blocks.push({
      type: 'resource_link',
      uri: buildGavetaNoteUri(candidate.id),
      name: candidate.title ?? row.title,
      mimeType: 'application/json',
    });
    if (blocks.length >= MCP_TOOL_RESOURCE_LINK_CAP) {
      break;
    }
  }
  return blocks;
}

async function ensureIndexed(index: VaultIndex): Promise<void> {
  if (index.notes().length === 0) {
    await index.rebuild();
  }
}

async function indexedNoteTitleMap(vaultRoot: string): Promise<Map<string, { title: string }>> {
  const index = await openVaultIndex(vaultRoot);
  try {
    await ensureIndexed(index);
    const map = new Map<string, { title: string }>();
    for (const note of index.notes()) {
      if (note.id === null || !isUlid(note.id)) {
        continue;
      }
      map.set(note.id, { title: note.title });
    }
    return map;
  } finally {
    index.close();
  }
}

export async function appendMcpResourceLinks(
  toolName: string,
  exitCode: number,
  stdout: string,
  ctx: McpResourceContext,
  vaultOption?: string,
): Promise<readonly McpResourceLinkBlock[]> {
  if (exitCode !== 0 || !MCP_RESOURCE_LINK_TOOLS.has(toolName)) {
    return [];
  }
  let envelope: unknown;
  try {
    envelope = JSON.parse(stdout);
  } catch {
    return [];
  }
  const candidates = extractNoteRefsFromSuccessEnvelope(toolName, envelope);
  if (candidates.length === 0) {
    return [];
  }
  const located = await discoverVault({
    cwd: ctx.cwd,
    env: ctx.env,
    ...(vaultOption === undefined ? {} : { vaultOption }),
  });
  const indexed = await indexedNoteTitleMap(located.root);
  return noteRefsToResourceLinkBlocks(candidates, indexed);
}
