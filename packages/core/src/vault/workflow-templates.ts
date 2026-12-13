import { lstat, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getActiveLocale, type Locale } from '@gaveta/i18n';
import { GavetaError } from '../errors.ts';
import { pathOutsideVault } from './errors.ts';
import { hasNodeErrorCode } from './node-error.ts';
import { isInsideVault, readVaultText, writeVaultText } from './paths.ts';
import { NOTE_TEMPLATES_DIRECTORY, type NoteTemplateInitResult } from './templates.ts';

const sourcesDir = joinModuleDir('workflow-template-sources');

function joinModuleDir(segment: string): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), segment);
}

export const WORKFLOW_TEMPLATES_DIRECTORY = `${NOTE_TEMPLATES_DIRECTORY}/workflow`;

export const BUNDLED_WORKFLOW_TEMPLATE_IDS = [
  'implementation-plan',
  'adr',
  'codebase-exploration',
] as const;

export type WorkflowTemplateId = (typeof BUNDLED_WORKFLOW_TEMPLATE_IDS)[number];

function bundledKey(id: WorkflowTemplateId, locale: Locale): `${WorkflowTemplateId}.${Locale}` {
  return `${id}.${locale}`;
}

function readBundledWorkflowTemplate(id: WorkflowTemplateId, locale: Locale): string {
  const file = path.join(sourcesDir, `${id}.${locale}.html`);
  return readFileSync(file, 'utf8').trimEnd();
}

function loadBundledWorkflowTemplates(): Readonly<
  Record<`${WorkflowTemplateId}.${Locale}`, string>
> {
  const out = {} as Record<`${WorkflowTemplateId}.${Locale}`, string>;
  for (const id of BUNDLED_WORKFLOW_TEMPLATE_IDS) {
    out[bundledKey(id, 'en')] = readBundledWorkflowTemplate(id, 'en');
    out[bundledKey(id, 'es')] = readBundledWorkflowTemplate(id, 'es');
  }
  return out;
}

export const BUNDLED_WORKFLOW_TEMPLATES = loadBundledWorkflowTemplates();

/** Vault-relative path for a locale-specific workflow template (both variants are installed). */
export function workflowTemplateRelativePath(id: WorkflowTemplateId, locale: Locale): string {
  return `${WORKFLOW_TEMPLATES_DIRECTORY}/${id}.${locale}.html`;
}

export function bundledWorkflowTemplatePaths(): readonly string[] {
  return BUNDLED_WORKFLOW_TEMPLATE_IDS.flatMap((id) => [
    workflowTemplateRelativePath(id, 'en'),
    workflowTemplateRelativePath(id, 'es'),
  ]);
}

export async function readWorkflowTemplateBody(
  vaultRoot: string,
  id: WorkflowTemplateId,
  locale: Locale = getActiveLocale(),
): Promise<string> {
  const relative = workflowTemplateRelativePath(id, locale);
  const absolute = path.join(vaultRoot, ...relative.split('/'));
  if (!isInsideVault(vaultRoot, absolute)) {
    throw pathOutsideVault();
  }
  const listed = await lstatOrNull(absolute);
  if (listed === null) {
    throw new GavetaError('E_ARG_INVALID');
  }
  if (listed.isSymbolicLink()) {
    throw pathOutsideVault();
  }
  if (!listed.isFile()) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const text = await readVaultText(vaultRoot, relative);
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new GavetaError('E_ARG_INVALID');
  }
  return text;
}

export async function writeDefaultWorkflowTemplates(
  vaultRoot: string,
): Promise<NoteTemplateInitResult> {
  const created: string[] = [];
  const preserved: string[] = [];
  const templatesRoot = path.join(vaultRoot, ...WORKFLOW_TEMPLATES_DIRECTORY.split('/'));
  if (!isInsideVault(vaultRoot, templatesRoot)) {
    throw pathOutsideVault();
  }
  await mkdir(templatesRoot, { recursive: true });
  for (const id of BUNDLED_WORKFLOW_TEMPLATE_IDS) {
    for (const locale of ['en', 'es'] as const) {
      const relative = workflowTemplateRelativePath(id, locale);
      const absolute = path.join(vaultRoot, ...relative.split('/'));
      if (!isInsideVault(vaultRoot, absolute)) {
        throw pathOutsideVault();
      }
      const listed = await lstatOrNull(absolute);
      if (listed !== null) {
        if (listed.isSymbolicLink()) {
          throw pathOutsideVault();
        }
        preserved.push(relative);
        continue;
      }
      const body = BUNDLED_WORKFLOW_TEMPLATES[bundledKey(id, locale)];
      await writeVaultText(vaultRoot, relative, `${body}\n`);
      created.push(relative);
    }
  }
  return { created, preserved };
}

async function lstatOrNull(target: string): Promise<Awaited<ReturnType<typeof lstat>> | null> {
  try {
    return await lstat(target);
  } catch (error) {
    if (hasNodeErrorCode(error, 'ENOENT')) {
      return null;
    }
    throw error;
  }
}
