import { isValidSectionAnchor } from './section-anchor.ts';

/**
 * Deep link format for the web shell: `/nota/:ref` with an optional fragment `#section-id`.
 * `:ref` is a ULID when indexed, otherwise a vault-relative path. The fragment must satisfy
 * {@link isValidSectionAnchor} (same contract as T5.2 CLI `read` and MCP section scope).
 */

/** Parses `location.hash` into a section id, or null when absent or invalid. */
export function parseLocationSectionHash(hash: string): string | null {
  if (hash.length === 0) {
    return null;
  }
  const trimmed = hash.trim();
  if (!trimmed.startsWith('#')) {
    return null;
  }
  const raw = trimmed.slice(1);
  if (raw.length === 0) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!isValidSectionAnchor(decoded)) {
    return null;
  }
  return decoded;
}

/** Stable ref for `gaveta read <ref>` and MCP tools (`id` or `id#section-id`). */
export function buildGavetaReadRef(noteId: string, sectionId?: string | null): string {
  const trimmedId = noteId.trim();
  if (trimmedId.length === 0) {
    throw new Error('noteId required');
  }
  if (sectionId === undefined || sectionId === null) {
    return trimmedId;
  }
  if (!isValidSectionAnchor(sectionId)) {
    throw new Error('invalid sectionId');
  }
  return `${trimmedId}#${sectionId}`;
}

/** MCP resource URI (`gaveta://note/{id}`) with optional `#section-id` fragment. */
export function buildGavetaNoteUri(noteId: string, sectionId?: string | null): string {
  const base = `gaveta://note/${noteId.trim()}`;
  if (sectionId === undefined || sectionId === null) {
    return base;
  }
  if (!isValidSectionAnchor(sectionId)) {
    throw new Error('invalid sectionId');
  }
  return `${base}#${sectionId}`;
}

/** Absolute viewer URL for sharing (origin + `/nota/:ref` + optional hash). */
export function buildViewerNoteUrl(
  origin: string,
  noteRef: string,
  sectionId?: string | null,
): string {
  const base = new URL(`/nota/${encodeURIComponent(noteRef)}`, origin);
  if (sectionId !== undefined && sectionId !== null && isValidSectionAnchor(sectionId)) {
    base.hash = sectionId;
  }
  return base.toString();
}

/** Value copied for agents: prefer gaveta URI when the note has a ULID id. */
export function formatGavetaLinkForClipboard(
  noteId: string | null,
  noteRef: string,
  sectionId?: string | null,
): string {
  if (noteId !== null && noteId.length > 0) {
    return buildGavetaNoteUri(noteId, sectionId);
  }
  return buildGavetaReadRef(noteRef, sectionId);
}
