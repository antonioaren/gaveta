import { describe, expect, it } from 'vitest';
import { GavetaError } from '../errors.ts';
import { isValidSectionAnchor, splitRefAnchor } from './ref.ts';

describe('splitRefAnchor', () => {
  it('leaves refs without a hash unchanged', () => {
    expect(splitRefAnchor('Usar SQLite')).toEqual({
      noteRef: 'Usar SQLite',
      sectionId: null,
    });
    expect(splitRefAnchor('  notas/foo.html  ')).toEqual({
      noteRef: 'notas/foo.html',
      sectionId: null,
    });
  });

  it('splits note ref and section id on the first hash', () => {
    expect(splitRefAnchor('my-note#intro')).toEqual({
      noteRef: 'my-note',
      sectionId: 'intro',
    });
    expect(splitRefAnchor('lectura.html#tareas')).toEqual({
      noteRef: 'lectura.html',
      sectionId: 'tareas',
    });
  });

  it('rejects empty note or section parts', () => {
    expect(() => splitRefAnchor('#intro')).toThrow(GavetaError);
    expect(() => splitRefAnchor('note#')).toThrow(GavetaError);
    expect(() => splitRefAnchor('   #x')).toThrow(GavetaError);
  });

  it('rejects anchors that are not valid section ids', () => {
    expect(() => splitRefAnchor('note#javascript:alert(1)')).toThrow(GavetaError);
    expect(() => splitRefAnchor('note#../escape')).toThrow(GavetaError);
    expect(() => splitRefAnchor('note#foo/bar')).toThrow(GavetaError);
  });
});

describe('isValidSectionAnchor', () => {
  it('accepts contract section ids', () => {
    expect(isValidSectionAnchor('intro')).toBe(true);
    expect(isValidSectionAnchor('resumen-2')).toBe(true);
  });

  it('rejects traversal and URL-like payloads', () => {
    expect(isValidSectionAnchor('..')).toBe(false);
    expect(isValidSectionAnchor('javascript:x')).toBe(false);
    expect(isValidSectionAnchor('')).toBe(false);
  });
});
