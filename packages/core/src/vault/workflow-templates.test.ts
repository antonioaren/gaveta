import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setActiveLocale } from '@gaveta/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { validateNote } from '../validate.ts';
import { createDefaultVaultConfig, writeVaultConfig } from './config.ts';
import { withTemp } from './fixture.ts';
import { GAVETA_DIRECTORY } from './constants.ts';
import { initVault } from './init.ts';
import {
  BUNDLED_WORKFLOW_TEMPLATE_IDS,
  BUNDLED_WORKFLOW_TEMPLATES,
  readWorkflowTemplateBody,
  workflowTemplateRelativePath,
  writeDefaultWorkflowTemplates,
} from './workflow-templates.ts';

async function makeVault(parent: string): Promise<string> {
  const root = join(parent, 'vault');
  await mkdir(join(root, GAVETA_DIRECTORY), { recursive: true });
  await writeVaultConfig(root, createDefaultVaultConfig());
  return root;
}

const EXPECTED_WORKFLOW_PATHS = BUNDLED_WORKFLOW_TEMPLATE_IDS.flatMap((id) => [
  workflowTemplateRelativePath(id, 'en'),
  workflowTemplateRelativePath(id, 'es'),
]);

const TEMPLATE_NOTE_ID = '01JB7Z3K9QX4T5M2N8V6R0WYHC';

function workflowTemplateDocument(body: string): string {
  const content = body.replaceAll('{{title}}', 'Workflow template');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>Workflow template</title>',
    `<meta name="gaveta:id" content="${TEMPLATE_NOTE_ID}">`,
    '<meta name="gaveta:type" content="doc">',
    '<meta name="gaveta:created" content="2026-10-22T12:00:00Z">',
    '<link rel="stylesheet" href=".gaveta/theme.css">',
    '</head>',
    '<body>',
    content,
    '</body>',
    '</html>',
  ].join('\n');
}

describe('workflow note templates', () => {
  afterEach(() => {
    setActiveLocale('en');
  });

  it('ships en and es bodies for every bundled workflow template', () => {
    for (const id of BUNDLED_WORKFLOW_TEMPLATE_IDS) {
      expect(BUNDLED_WORKFLOW_TEMPLATES[`${id}.en`]).toBeTruthy();
      expect(BUNDLED_WORKFLOW_TEMPLATES[`${id}.es`]).toBeTruthy();
    }
  });

  it('validates every bundled workflow template when wrapped as a doc note', () => {
    for (const [key, html] of Object.entries(BUNDLED_WORKFLOW_TEMPLATES)) {
      const result = validateNote(workflowTemplateDocument(html));
      expect(result.ok, key).toBe(true);
    }
  });

  it('writes missing workflow templates on init without overwriting customized files', async () => {
    await withTemp(async (parent) => {
      const root = join(parent, 'vault');
      await mkdir(root, { recursive: true });
      const created = await initVault({ cwd: root });
      for (const relative of EXPECTED_WORKFLOW_PATHS) {
        expect(created.created, relative).toContain(relative);
      }

      const customPath = workflowTemplateRelativePath('adr', 'en');
      const custom = '<article><h1>{{title}}</h1><p data-g-custom="yes">Mine</p></article>\n';
      await writeFile(join(root, customPath), custom, 'utf8');

      const again = await initVault({ cwd: root });
      expect(again.created).not.toContain(customPath);
      expect(again.preserved).toContain(customPath);
      const { readFile } = await import('node:fs/promises');
      expect(await readFile(join(root, customPath), 'utf8')).toBe(custom);
    });
  });

  it('writeDefaultWorkflowTemplates only creates files that are missing', async () => {
    await withTemp(async (parent) => {
      const root = await makeVault(parent);
      const first = await writeDefaultWorkflowTemplates(root);
      expect([...first.created].sort()).toEqual([...EXPECTED_WORKFLOW_PATHS].sort());
      expect(first.preserved).toEqual([]);

      const second = await writeDefaultWorkflowTemplates(root);
      expect(second.created).toEqual([]);
      expect([...second.preserved].sort()).toEqual([...EXPECTED_WORKFLOW_PATHS].sort());
    });
  });

  it('readWorkflowTemplateBody resolves locale from the active CLI locale', async () => {
    await withTemp(async (parent) => {
      const root = await makeVault(parent);
      await writeDefaultWorkflowTemplates(root);
      setActiveLocale('es');
      const body = await readWorkflowTemplateBody(root, 'implementation-plan');
      expect(body).toContain('Objetivo');
      setActiveLocale('en');
      const enBody = await readWorkflowTemplateBody(root, 'implementation-plan');
      expect(enBody).toContain('Goal');
    });
  });
});
