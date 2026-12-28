import { createHash } from 'node:crypto';
import {
  DEFAULT_MERMAID_BOOT_JS,
  DEFAULT_MERMAID_LICENSE,
  DEFAULT_MERMAID_MIN_JS,
  MERMAID_BOOT_RELATIVE,
  MERMAID_LICENSE_RELATIVE,
  MERMAID_MIN_RELATIVE,
} from '../mermaid/assets.ts';
import { DEFAULT_THEME_CSS } from '../theme/theme.ts';
import { GAVETA_DIRECTORY } from './constants.ts';

const THEME_RELATIVE_PATH = `${GAVETA_DIRECTORY}/theme.css`;

/** Legacy theme.css shipped before per-vault asset hash tracking. */
export const LEGACY_THEME_CSS = `/* gaveta default theme */\n`;

function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

export const BUNDLED_VAULT_ASSET_PATHS: readonly string[] = [
  THEME_RELATIVE_PATH,
  MERMAID_MIN_RELATIVE,
  MERMAID_BOOT_RELATIVE,
  MERMAID_LICENSE_RELATIVE,
];

export const BUNDLED_VAULT_ASSET_CONTENT: Readonly<Record<string, string>> = {
  [THEME_RELATIVE_PATH]: DEFAULT_THEME_CSS,
  [MERMAID_MIN_RELATIVE]: DEFAULT_MERMAID_MIN_JS,
  [MERMAID_BOOT_RELATIVE]: DEFAULT_MERMAID_BOOT_JS,
  [MERMAID_LICENSE_RELATIVE]: DEFAULT_MERMAID_LICENSE,
};

/**
 * Known content hashes for each bundled vault asset. When a release changes bundled
 * files, append the previous release hash here so upgrades can replace untouched files.
 */
/** Earlier default themes, oldest first, so upgradeVaultAssets still replaces untouched copies. */
const PREVIOUS_DEFAULT_THEME_SHA256: readonly string[] = [
  // Before the warm palette.
  'acc7885935bcd009ae4f5cdf7941af80061d63008732303e8c458c02ccce04d5',
  // Warm palette.
  'fc18cdf468ef605b7ca823b5fcdc7427734a3c3ce08c18fab1aa5920bd2fcaf5',
  // Zinc and indigo (T3.20).
  'cc8f144980ff4461013c68ddf9a2eb225abc9271ba87632e0454e2a6a9f8b9f4',
  // Zinc and indigo, polished (T3.22).
  'c5cda9ce6d283516f1fc28c81a232d9fefdb37516651c6b307e4bc28c558b219',
  // Petrol and manila (T3.23).
  '28adec3fd8dcae1d965bb59f96373af104b23f652d0e69fff542368755c35257',
];

export const SHIPPED_VAULT_ASSET_HASHES: Readonly<Record<string, readonly string[]>> = {
  [THEME_RELATIVE_PATH]: [
    sha256(DEFAULT_THEME_CSS),
    ...PREVIOUS_DEFAULT_THEME_SHA256,
    sha256(LEGACY_THEME_CSS),
  ],
  [MERMAID_MIN_RELATIVE]: [sha256(DEFAULT_MERMAID_MIN_JS)],
  [MERMAID_BOOT_RELATIVE]: [sha256(DEFAULT_MERMAID_BOOT_JS)],
  [MERMAID_LICENSE_RELATIVE]: [sha256(DEFAULT_MERMAID_LICENSE)],
};

export function hashForBundledVaultAsset(relative: string): string {
  const content = BUNDLED_VAULT_ASSET_CONTENT[relative];
  if (content === undefined) {
    throw new Error(`unknown bundled vault asset: ${relative}`);
  }
  return sha256(content);
}

export function isKnownShippedAssetHash(relative: string, fileHash: string): boolean {
  const known = SHIPPED_VAULT_ASSET_HASHES[relative];
  if (known === undefined) {
    return false;
  }
  return known.includes(fileHash);
}
