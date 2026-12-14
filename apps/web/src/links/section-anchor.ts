import { inspectVaultPath } from '../../../../packages/core/src/links/path.ts';

/** Matches {@link isValidSectionAnchor} in `packages/core/src/links/ref.ts` without importing sqlite. */
export function isValidSectionAnchor(value: string): boolean {
  if (value.length === 0 || value.length > 120 || value !== value.trim() || value.includes('\0')) {
    return false;
  }
  if (value.includes('#') || value.includes('?') || value.includes('/')) {
    return false;
  }
  const inspected = inspectVaultPath(value);
  if (!inspected.ok) {
    return false;
  }
  return inspected.path === value;
}
