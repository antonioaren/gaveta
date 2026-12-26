/** Above this many nodes the board draws small markers: cards do not scale to big vaults. */
export const CARD_NODE_LIMIT = 80;
/** From this many nodes cards get smaller, so the board does not have to shrink as much. */
export const COMPACT_NODE_LIMIT = 24;

export const MARKER_SIZE = { width: 18, height: 12 } as const;

export type MeasureText = (text: string) => number;

export interface GraphCard {
  readonly label: string;
  readonly width: number;
  readonly height: number;
  /** Offsets from the left edge of the card. */
  readonly iconX: number;
  readonly labelX: number;
  readonly countX: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

const ICON_SIZE = 20;
/** Share of the board that cards and the space around them may take. */
const MAX_BOARD_FILL = 0.38;

export function truncateToWidth(text: string, maxWidth: number, measure: MeasureText): string {
  if (measure(text) <= maxWidth) {
    return text;
  }
  const letters = Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);
  while (letters.length > 1) {
    letters.pop();
    const candidate = `${letters.join('').trimEnd()}…`;
    if (measure(candidate) <= maxWidth) {
      return candidate;
    }
  }
  return `${letters.join('')}…`;
}

export function graphCard(
  title: string,
  links: number,
  measure: MeasureText,
  compact: boolean,
): GraphCard {
  const padding = compact ? 9 : 13;
  const label = truncateToWidth(title, compact ? 160 : 190, measure);
  const labelX = padding + ICON_SIZE + 8;
  const countX = labelX + Math.ceil(measure(label)) + 9;
  return {
    label,
    width: countX + Math.ceil(measure(String(links))) + padding,
    height: compact ? 34 : 44,
    iconX: padding,
    labelX,
    countX,
  };
}

/** The canvas size when the boxes fit in it, or a bigger board with the same shape. */
export function boardSize(boxes: readonly Size[], canvas: Size, gap: number): Size {
  let area = 0;
  let widest = 0;
  for (const box of boxes) {
    area += (box.width + gap) * (box.height + gap);
    widest = Math.max(widest, box.width + gap);
  }
  const scale = Math.max(
    1,
    Math.sqrt(area / MAX_BOARD_FILL / (canvas.width * canvas.height)),
    (widest * 2.2) / canvas.width,
  );
  return { width: Math.round(canvas.width * scale), height: Math.round(canvas.height * scale) };
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let ems = 0;
  for (const letter of text) {
    if (/[ .,:;'!|()[\]ijltfrI]/u.test(letter)) {
      ems += 0.36;
    } else if (/[mwMW@%]/u.test(letter)) {
      ems += 0.95;
    } else {
      ems += /[\p{Lu}\p{Extended_Pictographic}]/u.test(letter) ? 0.72 : 0.6;
    }
  }
  return ems * fontSize;
}
