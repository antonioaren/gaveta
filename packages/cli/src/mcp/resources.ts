import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ListResourcesResult, ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import {
  discoverVault,
  GavetaError,
  GavetaOperationError,
  GavetaRefError,
  isUlid,
  openVaultIndex,
  readNote,
  type NoteOutline,
  type VaultIndex,
} from '@gaveta/core';
import { resolveCliLocale, setActiveLocale } from '@gaveta/i18n';
import { renderFailure, renderSuccess, type JsonErrorBody } from '../envelope.ts';
import { CliFailure } from '../failure.ts';
import { hm, localizeDetails } from '../messages.ts';

export const MCP_RESOURCE_COMMAND = 'mcp.resource';

export const GAVETA_NOTE_URI_TEMPLATE = 'gaveta://note/{noteId}';
export const GAVETA_NOTE_OUTLINE_URI_TEMPLATE = 'gaveta://note/{noteId}/outline';

/** Maximum resources returned from a single list callback. */
export const GAVETA_NOTE_RESOURCE_LIST_CAP = 500;

export type GavetaNoteResourceVariant = 'note' | 'outline';

export interface ParsedGavetaNoteUri {
  readonly noteId: string;
  readonly variant: GavetaNoteResourceVariant;
}

export interface McpResourceContext {
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
}

export interface GavetaNoteResourcePayload {
  readonly id: string;
  readonly title: string;
  readonly type: string;
  readonly tags: readonly string[];
  readonly hash: string;
  readonly path: string;
  readonly outline?: NoteOutline;
}

/**
 * Builds a `gaveta://note/{noteId}` URI for MCP resource links (T5.4+).
 */
export function buildGavetaNoteUri(
  noteId: string,
  variant: GavetaNoteResourceVariant = 'note',
): string {
  if (variant === 'outline') {
    return `gaveta://note/${noteId}/outline`;
  }
  return `gaveta://note/${noteId}`;
}

/**
 * Parses note resource URIs. Rejects unknown shapes and non-ULID ids.
 */
export function parseGavetaNoteUri(uri: string | URL): ParsedGavetaNoteUri {
  let url: URL;
  try {
    url = typeof uri === 'string' ? new URL(uri) : uri;
  } catch {
    throw invalidUri();
  }
  if (url.protocol !== 'gaveta:' || url.hostname !== 'note') {
    throw invalidUri();
  }
  const segments = url.pathname.split('/').filter((segment) => segment.length > 0);
  if (segments.length === 0 || segments.length > 2) {
    throw invalidUri();
  }
  const noteId = segments[0] ?? '';
  if (!isUlid(noteId)) {
    throw new CliFailure(
      'E_ARG_INVALID',
      { noteId },
      { problem: 'cli.mcp.resource.invalidNoteId' },
    );
  }
  if (segments.length === 1) {
    return { noteId, variant: 'note' };
  }
  if (segments[1] === 'outline') {
    return { noteId, variant: 'outline' };
  }
  throw invalidUri();
}

function invalidUri(): CliFailure {
  return new CliFailure('E_ARG_INVALID', {}, { problem: 'cli.mcp.resource.invalidUri' });
}

function applyLocale(ctx: McpResourceContext): void {
  setActiveLocale(resolveCliLocale({ env: ctx.env }));
}

async function resolveMcpVaultRoot(ctx: McpResourceContext): Promise<string> {
  const located = await discoverVault({ cwd: ctx.cwd, env: ctx.env });
  return located.root;
}

async function ensureIndexed(index: VaultIndex): Promise<void> {
  if (index.notes().length === 0) {
    await index.rebuild();
  }
}

function toErrorBody(error: unknown): JsonErrorBody {
  if (error instanceof GavetaError) {
    const body: JsonErrorBody = {
      code: error.code,
      message: error.message,
      hint: error.hint,
    };
    if (error instanceof CliFailure && error.details !== undefined) {
      const details = localizeDetails(error.details);
      return details === undefined ? body : { ...body, details };
    }
    if (error instanceof GavetaOperationError) {
      return { ...body, details: error.details };
    }
    if (error instanceof GavetaRefError) {
      return { ...body, details: error.details };
    }
    return body;
  }
  return {
    code: 'E_INTERNAL',
    message: hm('cli.auto.ha_ocurrido_un_error_interno'),
    hint: hm('cli.auto.vuelve_a_ejecutar_el_comando_si_se_repite_es_un_'),
  };
}

function resourceJsonText(ok: boolean, payload: unknown): string {
  return ok
    ? renderSuccess(MCP_RESOURCE_COMMAND, payload, []).trimEnd()
    : renderFailure(MCP_RESOURCE_COMMAND, payload as JsonErrorBody).trimEnd();
}

function readResult(uri: string, text: string): ReadResourceResult {
  return {
    contents: [
      {
        uri,
        mimeType: 'application/json',
        text,
      },
    ],
  };
}

async function loadNotePayload(
  vaultRoot: string,
  noteId: string,
  variant: GavetaNoteResourceVariant,
): Promise<GavetaNoteResourcePayload> {
  const as = variant === 'outline' ? 'outline' : 'html';
  const note = await readNote({ vaultRoot, ref: noteId, as });
  const index = await openVaultIndex(vaultRoot);
  try {
    await ensureIndexed(index);
    const rows = index.notesById(noteId);
    const tags = rows[0]?.tags ?? [];
    if (note.id === null || note.type === null) {
      throw new GavetaError('E_META_MISSING');
    }
    const base: GavetaNoteResourcePayload = {
      id: note.id,
      title: note.title,
      type: note.type,
      tags,
      hash: note.hash,
      path: note.path,
    };
    if (variant === 'outline' && note.as === 'outline') {
      return { ...base, outline: note.outline };
    }
    return base;
  } finally {
    index.close();
  }
}

export async function readGavetaNoteResource(
  uri: string | URL,
  ctx: McpResourceContext,
): Promise<ReadResourceResult> {
  applyLocale(ctx);
  const canonical = typeof uri === 'string' ? uri : uri.toString();
  const parsed = parseGavetaNoteUri(uri);
  try {
    const vaultRoot = await resolveMcpVaultRoot(ctx);
    const payload = await loadNotePayload(vaultRoot, parsed.noteId, parsed.variant);
    return readResult(canonical, resourceJsonText(true, payload));
  } catch (error) {
    const body = toErrorBody(error);
    return readResult(canonical, resourceJsonText(false, body));
  }
}

export async function listGavetaNoteResources(
  ctx: McpResourceContext,
): Promise<ListResourcesResult> {
  applyLocale(ctx);
  const vaultRoot = await resolveMcpVaultRoot(ctx);
  const index = await openVaultIndex(vaultRoot);
  try {
    await ensureIndexed(index);
    const notes = index
      .notes()
      .filter((note): note is typeof note & { id: string } => note.id !== null && isUlid(note.id))
      .sort((left, right) => left.path.localeCompare(right.path));
    const capped = notes.slice(0, GAVETA_NOTE_RESOURCE_LIST_CAP);
    const resources = capped.map((note) => ({
      uri: buildGavetaNoteUri(note.id),
      name: note.title,
      mimeType: 'application/json',
      description: hm('cli.mcp.resource.noteDescription', { title: note.title }),
    }));
    const result: ListResourcesResult = { resources };
    if (notes.length > GAVETA_NOTE_RESOURCE_LIST_CAP) {
      return {
        ...result,
        nextCursor: String(GAVETA_NOTE_RESOURCE_LIST_CAP),
      };
    }
    return result;
  } finally {
    index.close();
  }
}

async function completeNoteIds(value: string, ctx: McpResourceContext): Promise<string[]> {
  applyLocale(ctx);
  const vaultRoot = await resolveMcpVaultRoot(ctx);
  const index = await openVaultIndex(vaultRoot);
  try {
    await ensureIndexed(index);
    const prefix = value.trim().toLowerCase();
    const ids = index
      .notes()
      .map((note) => note.id)
      .filter((id): id is string => id !== null && isUlid(id));
    const filtered =
      prefix.length === 0 ? ids : ids.filter((id) => id.toLowerCase().startsWith(prefix));
    return filtered.slice(0, 25);
  } finally {
    index.close();
  }
}

export function registerGavetaMcpResources(server: McpServer, ctx: McpResourceContext): void {
  const listCallback = async () => listGavetaNoteResources(ctx);
  const completeNoteId = async (value: string) => completeNoteIds(value, ctx);

  server.registerResource(
    'gaveta_note',
    new ResourceTemplate(GAVETA_NOTE_URI_TEMPLATE, {
      list: listCallback,
      complete: { noteId: completeNoteId },
    }),
    {
      description: hm('cli.mcp.resource.templateNote'),
      mimeType: 'application/json',
    },
    async (uri) => readGavetaNoteResource(uri, ctx),
  );

  server.registerResource(
    'gaveta_note_outline',
    new ResourceTemplate(GAVETA_NOTE_OUTLINE_URI_TEMPLATE, {
      list: undefined,
      complete: { noteId: completeNoteId },
    }),
    {
      description: hm('cli.mcp.resource.templateOutline'),
      mimeType: 'application/json',
    },
    async (uri) => readGavetaNoteResource(uri, ctx),
  );
}
