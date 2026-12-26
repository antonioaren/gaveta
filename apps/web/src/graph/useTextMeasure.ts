import { useEffect, useState } from 'react';
import { estimateTextWidth, type MeasureText } from './graph-cards.ts';

/** Same family, weight and size as `.graph-view__label`. */
const LABEL_FONT_SIZE = 15;
const LABEL_FONT = `600 ${String(LABEL_FONT_SIZE)}px Barlow`;

function createMeasure(): MeasureText {
  const context =
    typeof CanvasRenderingContext2D === 'undefined'
      ? null
      : document.createElement('canvas').getContext('2d');
  if (context === null) {
    return (text) => estimateTextWidth(text, LABEL_FONT_SIZE);
  }
  context.font = LABEL_FONT;
  return (text) => context.measureText(text).width;
}

/** Measures card labels. Null until the label font is ready, so cards never change size. */
export function useTextMeasure(): MeasureText | null {
  const [measure, setMeasure] = useState<MeasureText | null>(() =>
    'fonts' in document ? null : createMeasure(),
  );

  useEffect(() => {
    if (!('fonts' in document)) {
      return;
    }
    let live = true;
    const done = (): void => {
      if (live) {
        setMeasure(createMeasure);
      }
    };
    document.fonts.load(LABEL_FONT).then(done, done);
    return () => {
      live = false;
    };
  }, []);

  return measure;
}
