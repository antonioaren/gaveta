import { describe, expect, it } from 'vitest';
import {
  buildGavetaNoteUri,
  buildGavetaReadRef,
  buildViewerNoteUrl,
  parseLocationSectionHash,
} from './gaveta-note-link.ts';

const NOTE_ID = '01JB7Z3K9QX4T5M2N8V6R0WYHE';

describe('parseLocationSectionHash', () => {
  it('returns null for empty or hash-only fragments', () => {
    expect(parseLocationSectionHash('')).toBeNull();
    expect(parseLocationSectionHash('#')).toBeNull();
    expect(parseLocationSectionHash('   ')).toBeNull();
  });

  it('accepts contract section ids from location.hash', () => {
    expect(parseLocationSectionHash('#cuerpo')).toBe('cuerpo');
    expect(parseLocationSectionHash('#resumen-2')).toBe('resumen-2');
    expect(parseLocationSectionHash('  #intro  ')).toBe('intro');
  });

  it('decodes percent-encoded anchors', () => {
    expect(parseLocationSectionHash('#secci%C3%B3n')).toBe('sección');
  });

  it('ignores malicious or invalid anchors without throwing', () => {
    expect(parseLocationSectionHash('#javascript:alert(1)')).toBeNull();
    expect(parseLocationSectionHash('#../escape')).toBeNull();
    expect(parseLocationSectionHash('#foo/bar')).toBeNull();
    expect(parseLocationSectionHash('#%00')).toBeNull();
    expect(parseLocationSectionHash('#')).toBeNull();
    expect(parseLocationSectionHash('#%')).toBeNull();
  });
});

describe('buildGavetaReadRef', () => {
  it('builds id and id#section refs accepted by gaveta read', () => {
    expect(buildGavetaReadRef(NOTE_ID)).toBe(NOTE_ID);
    expect(buildGavetaReadRef(NOTE_ID, 'cuerpo')).toBe(`${NOTE_ID}#cuerpo`);
  });

  it('rejects invalid section ids', () => {
    expect(() => buildGavetaReadRef(NOTE_ID, 'bad/id')).toThrow();
  });
});

describe('buildGavetaNoteUri', () => {
  it('builds MCP resource URIs with optional section fragment', () => {
    expect(buildGavetaNoteUri(NOTE_ID)).toBe(`gaveta://note/${NOTE_ID}`);
    expect(buildGavetaNoteUri(NOTE_ID, 'detalle')).toBe(`gaveta://note/${NOTE_ID}#detalle`);
  });
});

describe('buildViewerNoteUrl', () => {
  it('documents shell deep links as /nota/:ref plus hash', () => {
    const url = buildViewerNoteUrl('https://127.0.0.1:8787/', NOTE_ID, 'cuerpo');
    expect(url).toBe(`https://127.0.0.1:8787/nota/${NOTE_ID}#cuerpo`);
  });
});
