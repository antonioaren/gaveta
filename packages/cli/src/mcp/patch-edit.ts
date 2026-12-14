import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  discoverVault,
  EXIT_CODES,
  exitCodeFor,
  formatDiagnostic,
  GavetaError,
  GavetaOperationError,
  GavetaRefError,
  patchNote,
  type EditNoteResult,
  type NoteWarning,
} from '@gaveta/core';
import { resolveCliLocale, setActiveLocale } from '@gaveta/i18n';
import { z } from 'zod/v4';
import { toCommandWarnings } from '../commands/notes.ts';
import { renderFailure, renderSuccess, type JsonErrorBody, type JsonWarning } from '../envelope.ts';
import { CliFailure } from '../failure.ts';
import { hm, localizeDetails, m } from '../messages.ts';
import type { AgentLogContext, AgentLogSession } from './agent-log.ts';
import type { AgentServeBridge } from './agent-serve-bridge.ts';
import { appendMcpResourceLinks } from './enrich-response.ts';
import type { McpResourceContext } from './resources.ts';
import type { McpInvokeResult } from './invoke.ts';

export const MCP_PATCH_EDIT_TOOL = 'patch_edit';

const patchEditSchema = {
  vault: z.string().min(1).optional().describe(m('cli.mcp.schemaVault')),
  lang: z.enum(['en', 'es']).optional().describe(m('cli.mcp.schemaLang')),
  ref: z.string().min(1).describe(m('cli.mcp.patchEdit.schemaRef')),
  if_match: z.string().min(1).describe(m('cli.mcp.patchEdit.schemaIfMatch')),
  edits: z
    .array(
      z.object({
        section_id: z.string().min(1).optional().describe(m('cli.mcp.patchEdit.schemaSectionId')),
        old_string: z.string().min(1).describe(m('cli.mcp.patchEdit.schemaOldString')),
        new_string: z.string().describe(m('cli.mcp.patchEdit.schemaNewString')),
      }),
    )
    .min(1)
    .describe(m('cli.mcp.patchEdit.schemaEdits')),
};

function readMcpVaultArg(args: Record<string, unknown>): string | undefined {
  const vault = args.vault;
  return typeof vault === 'string' && vault.length > 0 ? vault : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toErrorBody(error: GavetaError): JsonErrorBody {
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

function renderWarnings(
  warnings: readonly NoteWarning[],
):
  | { readonly ok: true; readonly json: JsonWarning[] }
  | { readonly ok: false; readonly exitCode: number; readonly error: JsonErrorBody } {
  const rendered: JsonWarning[] = [];
  for (const warning of toCommandWarnings(warnings)) {
    const formatted = formatDiagnostic(warning.code, warning.params ?? {});
    const exit = exitCodeFor(warning.code, {});
    if (exit !== null) {
      return {
        ok: false,
        exitCode: exit,
        error: { code: warning.code, message: formatted.message, hint: formatted.hint },
      };
    }
    rendered.push({ code: warning.code, message: formatted.message, hint: formatted.hint });
  }
  return { ok: true, json: rendered };
}

function presentPatch(edited: Extract<EditNoteResult, { ok: true }>): Record<string, unknown> {
  return {
    id: edited.id,
    path: edited.path,
    hash: edited.hash,
    title: edited.title,
    type: edited.type,
    section: edited.section,
  };
}

export async function invokePatchEditTool(
  args: unknown,
  ctx: McpResourceContext,
): Promise<McpInvokeResult> {
  const langFlag = isRecord(args) ? readLang(args) : undefined;
  setActiveLocale(
    resolveCliLocale(langFlag === undefined ? { env: ctx.env } : { env: ctx.env, langFlag }),
  );
  try {
    if (!isRecord(args)) {
      throw new CliFailure(
        'E_ARG_INVALID',
        {},
        { problem: 'cli.auto.los_argumentos_no_son_validos' },
      );
    }
    const vaultRoot = await resolveVaultRoot(args, ctx);
    const ref = readString(args.ref, 'ref');
    const ifMatch = readString(args.if_match, 'if_match');
    const edits = readEdits(args.edits);
    const patched = await patchNote({
      vaultRoot,
      ref,
      ifMatch,
      edits,
    });
    if (!patched.ok) {
      const warnings = renderWarnings(patched.warnings);
      if (!warnings.ok) {
        return {
          exitCode: warnings.exitCode,
          stdout: renderFailure(MCP_PATCH_EDIT_TOOL, warnings.error),
          stderr: '',
        };
      }
      return {
        exitCode: EXIT_CODES.validation,
        stdout: renderFailure(MCP_PATCH_EDIT_TOOL, {
          code: 'E_HTML_INVALID',
          message: formatDiagnostic('E_HTML_INVALID', {}).message,
          hint: formatDiagnostic('E_HTML_INVALID', {}).hint,
        }),
        stderr: '',
      };
    }
    const warnings = renderWarnings(patched.warnings);
    if (!warnings.ok) {
      return {
        exitCode: warnings.exitCode,
        stdout: renderFailure(MCP_PATCH_EDIT_TOOL, warnings.error),
        stderr: '',
      };
    }
    return {
      exitCode: EXIT_CODES.ok,
      stdout: renderSuccess(MCP_PATCH_EDIT_TOOL, presentPatch(patched), warnings.json),
      stderr: '',
    };
  } catch (error) {
    if (error instanceof GavetaError) {
      const exit = exitCodeFor(error.code, {}) ?? EXIT_CODES.internal;
      return {
        exitCode: exit,
        stdout: renderFailure(MCP_PATCH_EDIT_TOOL, toErrorBody(error)),
        stderr: '',
      };
    }
    return {
      exitCode: EXIT_CODES.internal,
      stdout: renderFailure(MCP_PATCH_EDIT_TOOL, {
        code: 'E_INTERNAL',
        message: m('cli.auto.ha_ocurrido_un_error_interno'),
        hint: m('cli.auto.vuelve_a_ejecutar_el_comando_si_se_repite_es_un_'),
      }),
      stderr: '',
    };
  }
}

function patchEditLogRefs(args: Record<string, unknown>): readonly string[] {
  const ref = args.ref;
  if (typeof ref !== 'string' || ref.trim().length === 0) {
    return [];
  }
  return [ref.trim()];
}

export function registerPatchEditMcpTool(
  server: McpServer,
  ctx: McpResourceContext,
  agentLogSession: AgentLogSession,
  agentServeBridge?: AgentServeBridge,
): void {
  server.registerTool(
    MCP_PATCH_EDIT_TOOL,
    {
      description: m('cli.mcp.patchEdit.description'),
      inputSchema: patchEditSchema,
    },
    async (args) => {
      const recordArgs = isRecord(args) ? args : {};
      const logCtx: AgentLogContext = { cwd: ctx.cwd, env: ctx.env };
      let result: McpInvokeResult;
      const refs = patchEditLogRefs(recordArgs);
      try {
        result = await invokePatchEditTool(args, ctx);
        const ok = result.exitCode === 0;
        await agentLogSession.recordNamedToolCall(
          MCP_PATCH_EDIT_TOOL,
          refs,
          'write',
          recordArgs,
          ok,
          logCtx,
        );
        await agentServeBridge?.notifyToolCall({
          tool: MCP_PATCH_EDIT_TOOL,
          op: 'write',
          refs,
          ok,
        });
      } catch (error: unknown) {
        await agentLogSession.recordNamedToolCall(
          MCP_PATCH_EDIT_TOOL,
          refs,
          'write',
          recordArgs,
          false,
          logCtx,
        );
        await agentServeBridge?.notifyToolCall({
          tool: MCP_PATCH_EDIT_TOOL,
          op: 'write',
          refs,
          ok: false,
        });
        throw error;
      }
      const text = result.stdout.length > 0 ? result.stdout : result.stderr;
      const vaultOption = readMcpVaultArg(recordArgs);
      const resourceLinks =
        result.exitCode === 0 && result.stdout.length > 0
          ? await appendMcpResourceLinks(
              MCP_PATCH_EDIT_TOOL,
              result.exitCode,
              result.stdout,
              ctx,
              vaultOption,
            )
          : [];
      return {
        content: [{ type: 'text', text }, ...resourceLinks],
        isError: result.exitCode !== 0,
      };
    },
  );
}

async function resolveVaultRoot(
  args: Record<string, unknown>,
  ctx: McpResourceContext,
): Promise<string> {
  const explicit = args.vault;
  if (explicit !== undefined) {
    const vault = readString(explicit, 'vault');
    const located = await discoverVault({ cwd: ctx.cwd, env: ctx.env, vaultOption: vault });
    return located.root;
  }
  const located = await discoverVault({ cwd: ctx.cwd, env: ctx.env });
  return located.root;
}

function readLang(args: Record<string, unknown>): string | undefined {
  const lang = args.lang;
  return typeof lang === 'string' ? lang : undefined;
}

function readString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) {
    throw new CliFailure('E_ARG_INVALID', {}, { problem: hm('cli.mcp.invalidField', { field }) });
  }
  return value;
}

interface PatchEditArg {
  readonly old_string: string;
  readonly new_string: string;
  readonly section_id?: string;
}

function readEdits(value: unknown): readonly PatchEditArg[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new CliFailure('E_ARG_INVALID', {}, { problem: 'cli.mcp.patchEdit.editsRequired' });
  }
  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new CliFailure(
        'E_ARG_INVALID',
        {},
        { problem: `cli.mcp.patchEdit.editInvalid:${String(index)}` },
      );
    }
    const old_string = readString(item.old_string, `edits[${String(index)}].old_string`);
    const new_string =
      typeof item.new_string === 'string' && !item.new_string.includes('\0')
        ? item.new_string
        : (() => {
            throw new CliFailure(
              'E_ARG_INVALID',
              {},
              {
                problem: hm('cli.mcp.invalidField', {
                  field: `edits[${String(index)}].new_string`,
                }),
              },
            );
          })();
    const edit: PatchEditArg = { old_string, new_string };
    if (item.section_id !== undefined) {
      return {
        ...edit,
        section_id: readString(item.section_id, `edits[${String(index)}].section_id`),
      };
    }
    return edit;
  });
}
