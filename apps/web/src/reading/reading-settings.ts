export const READING_SIZES = ['small', 'medium', 'large', 'largest'] as const;
export const READING_WIDTHS = ['narrow', 'medium', 'wide'] as const;
export const READING_FONTS = ['serif', 'sans'] as const;

export interface ReadingSettings {
  readonly size: (typeof READING_SIZES)[number];
  readonly width: (typeof READING_WIDTHS)[number];
  readonly font: (typeof READING_FONTS)[number];
}

export const DEFAULT_READING_SETTINGS: ReadingSettings = {
  size: 'medium',
  width: 'medium',
  font: 'serif',
};

const STORAGE_KEY = 'gaveta.readingSettings';

function oneOf<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

export function readReadingSettings(): ReadingSettings {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof stored === 'object' && stored !== null) {
      const { size, width, font } = stored as Record<string, unknown>;
      return {
        size: oneOf(READING_SIZES, size, DEFAULT_READING_SETTINGS.size),
        width: oneOf(READING_WIDTHS, width, DEFAULT_READING_SETTINGS.width),
        font: oneOf(READING_FONTS, font, DEFAULT_READING_SETTINGS.font),
      };
    }
  } catch {
    // Blocked storage or a value that is not JSON.
  }
  return DEFAULT_READING_SETTINGS;
}

export function writeReadingSettings(settings: ReadingSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore write failures.
  }
}
