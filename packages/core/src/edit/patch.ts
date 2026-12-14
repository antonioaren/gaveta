import { parse } from 'parse5';
import type { DefaultTreeAdapterMap } from 'parse5';
import { GavetaError, type ErrorCode } from '../errors.ts';
import { isValidSectionAnchor } from '../links/ref.ts';
import { GavetaOperationError } from '../ops/error.ts';

type ParseChild = DefaultTreeAdapterMap['childNode'];
type ParseDocument = DefaultTreeAdapterMap['document'];
type ParseElement = DefaultTreeAdapterMap['element'];

/** Max bytes for a single `new_string` in a patch edit (CLI stdin parity). */
export const MAX_PATCH_REPLACEMENT_CHARS = 1024 * 1024;

export interface PatchEdit {
  readonly sectionId?: string;
  readonly oldString: string;
  readonly newString: string;
}

export interface PatchEditInput {
  readonly sectionId?: string;
  readonly old_string: string;
  readonly new_string: string;
}

const PATCH_KEYS = ['vaultRoot', 'ref', 'ifMatch', 'edits'] as const;

interface ScopeBounds {
  readonly start: number;
  readonly end: number;
}

interface TagSpan {
  readonly startOffset: number;
  readonly endOffset: number;
}

/**
 * Apply ordered substring replacements to note HTML. Each `old_string` must match
 * exactly once inside its scope (full note or section inner HTML). Throws
 * {@link GavetaOperationError} when a match is missing or ambiguous.
 */
export function applyNotePatchEdits(
  html: string,
  edits: readonly PatchEdit[],
  defaultSectionId: string | null,
): string {
  let current = html;
  for (let index = 0; index < edits.length; index += 1) {
    const edit = edits[index];
    if (edit === undefined) {
      continue;
    }
    if (edit.newString.length > MAX_PATCH_REPLACEMENT_CHARS) {
      throw patchFailure('E_ARG_INVALID', index, { reason: 'size', length: edit.newString.length });
    }
  }
  for (let index = 0; index < edits.length; index += 1) {
    const edit = edits[index];
    if (edit === undefined) {
      continue;
    }
    const sectionId = edit.sectionId ?? defaultSectionId ?? null;
    const bounds = scopeBounds(current, sectionId);
    const scope = current.slice(bounds.start, bounds.end);
    const matches = countOccurrences(scope, edit.oldString);
    if (matches === 0) {
      throw patchFailure('E_PATCH_NOT_FOUND', index, { sectionId });
    }
    if (matches > 1) {
      throw patchFailure('E_PATCH_AMBIGUOUS', index, { sectionId, matches });
    }
    const nextScope =
      scope.slice(0, scope.indexOf(edit.oldString)) +
      edit.newString +
      scope.slice(scope.indexOf(edit.oldString) + edit.oldString.length);
    current = current.slice(0, bounds.start) + nextScope + current.slice(bounds.end);
  }
  return current;
}

export function readPatchEditRecord(options: unknown): {
  readonly vaultRoot: string;
  readonly ref: string;
  readonly ifMatch: string;
  readonly edits: readonly PatchEdit[];
} {
  const record = readRecord(options, PATCH_KEYS);
  const ifMatch = requiredHash(record.ifMatch);
  const rawEdits = record.edits;
  if (!Array.isArray(rawEdits) || rawEdits.length === 0) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const edits: PatchEdit[] = [];
  for (const item of rawEdits) {
    if (!isRecord(item)) {
      throw new GavetaError('E_ARG_INVALID');
    }
    const oldString = requiredNonEmptyString(item.old_string);
    const newString = requiredString(item.new_string);
    if (newString.length > MAX_PATCH_REPLACEMENT_CHARS) {
      throw new GavetaError('E_ARG_INVALID');
    }
    let sectionId: string | undefined;
    if (item.section_id !== undefined) {
      const candidate = requiredString(item.section_id);
      if (!isValidSectionAnchor(candidate)) {
        throw new GavetaError('E_ARG_INVALID');
      }
      sectionId = candidate;
    }
    edits.push(
      sectionId === undefined ? { oldString, newString } : { sectionId, oldString, newString },
    );
  }
  return {
    vaultRoot: requiredString(record.vaultRoot),
    ref: requiredString(record.ref),
    ifMatch,
    edits,
  };
}

function patchFailure(
  code: ErrorCode,
  index: number,
  details: Readonly<Record<string, unknown>>,
): GavetaOperationError {
  return new GavetaOperationError(code, { index }, { index, ...details });
}

function scopeBounds(html: string, sectionId: string | null): ScopeBounds {
  if (sectionId === null) {
    return { start: 0, end: html.length };
  }
  const document = parseDocument(html);
  const article = primaryArticle(document);
  if (article === null) {
    throw new GavetaError('E_SECTION_NOT_FOUND');
  }
  const matches = collectElements(
    article,
    (element) => elementName(element) === 'section' && attr(element, 'id') === sectionId,
  );
  if (matches.length === 0) {
    throw new GavetaError('E_SECTION_NOT_FOUND');
  }
  if (matches.length > 1) {
    throw new GavetaError('E_HTML_INVALID');
  }
  const target = matches[0];
  if (target === undefined) {
    throw new GavetaError('E_SECTION_NOT_FOUND');
  }
  const spans = elementSpans(target);
  if (spans === null) {
    throw new GavetaError('E_HTML_INVALID');
  }
  return { start: spans.startTag.endOffset, end: spans.endTag.startOffset };
}

function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) {
    return 0;
  }
  let count = 0;
  let offset = 0;
  while (offset <= haystack.length) {
    const found = haystack.indexOf(needle, offset);
    if (found === -1) {
      return count;
    }
    count += 1;
    offset = found + needle.length;
  }
  return count;
}

function parseDocument(html: string): ParseDocument {
  return parse(html, { scriptingEnabled: false, sourceCodeLocationInfo: true });
}

function primaryArticle(document: ParseDocument): ParseElement | null {
  const articles = collectElements(document, (element) => elementName(element) === 'article');
  return articles[0] ?? null;
}

function collectElements(
  root: ParseDocument | ParseElement,
  accept: (element: ParseElement) => boolean,
): ParseElement[] {
  const found: ParseElement[] = [];
  const stack: { nodes: readonly ParseChild[]; index: number }[] = [
    { nodes: root.childNodes, index: 0 },
  ];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    if (frame === undefined) {
      return found;
    }
    const node = frame.nodes[frame.index];
    if (node === undefined) {
      stack.pop();
      continue;
    }
    frame.index += 1;
    if (!isElementNode(node)) {
      continue;
    }
    const name = elementName(node);
    if (name === 'script' || name === 'style' || name === 'template') {
      continue;
    }
    if (accept(node)) {
      found.push(node);
    }
    stack.push({ nodes: node.childNodes, index: 0 });
  }
  return found;
}

function elementSpans(
  element: ParseElement,
): { readonly startTag: TagSpan; readonly endTag: TagSpan } | null {
  const location: unknown = element.sourceCodeLocation;
  if (!isRecord(location)) {
    return null;
  }
  const startTag = spanOf(location.startTag);
  const endTag = spanOf(location.endTag);
  if (startTag === null || endTag === null) {
    return null;
  }
  if (startTag.endOffset > endTag.startOffset) {
    return null;
  }
  return { startTag, endTag };
}

function spanOf(value: unknown): TagSpan | null {
  if (!isRecord(value)) {
    return null;
  }
  const startOffset = value.startOffset;
  const endOffset = value.endOffset;
  if (
    typeof startOffset !== 'number' ||
    typeof endOffset !== 'number' ||
    startOffset < 0 ||
    endOffset < startOffset
  ) {
    return null;
  }
  return { startOffset, endOffset };
}

function elementName(element: ParseElement): string {
  return element.tagName;
}

function attr(element: ParseElement, name: string): string | null {
  for (const attribute of element.attrs) {
    if (attribute.name === name) {
      return attribute.value;
    }
  }
  return null;
}

function isElementNode(node: ParseChild): node is ParseElement {
  return (
    node.nodeName !== '#text' && node.nodeName !== '#comment' && node.nodeName !== '#documentType'
  );
}

const CONTENT_HASH = /^sha256:[0-9a-f]{64}$/;

function requiredHash(value: unknown): string {
  const hash = requiredString(value);
  if (!CONTENT_HASH.test(hash)) {
    throw new GavetaError('E_ARG_INVALID');
  }
  return hash;
}

function readRecord(options: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!isRecord(options)) {
    throw new GavetaError('E_ARG_INVALID');
  }
  const record: Record<string, unknown> = {};
  for (const key of Object.keys(options)) {
    if (!keys.includes(key)) {
      throw new GavetaError('E_ARG_INVALID');
    }
    record[key] = options[key];
  }
  for (const key of keys) {
    if (key !== 'edits' && !(key in record)) {
      throw new GavetaError('E_ARG_INVALID');
    }
  }
  if (!('edits' in record)) {
    throw new GavetaError('E_ARG_INVALID');
  }
  return record;
}

function requiredString(value: unknown): string {
  if (typeof value !== 'string' || value.includes('\0')) {
    throw new GavetaError('E_ARG_INVALID');
  }
  return value;
}

function requiredNonEmptyString(value: unknown): string {
  const text = requiredString(value);
  if (text.length === 0) {
    throw new GavetaError('E_ARG_INVALID');
  }
  return text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
