import {describe, expect, it} from 'vitest';

import {
  alphaHex,
  annotationColor,
  classColor,
  hex6,
  instanceColor,
} from '@/lib/annotation-color';
import type {ClassDef} from '@/types/dataset';

const classes = [
  {id: 'c1', color: '#ff0000', name: 'car'},
  {id: 'c2', color: '#0000ff', name: 'tree'},
] as ClassDef[];

describe('classColor', () => {
  it('returns the class palette color', () => {
    expect(classColor(classes, 'c1')).toBe('#ff0000');
  });

  it('falls back when the class is missing', () => {
    expect(classColor(classes, 'gone')).toBe('#22c55e');
  });
});

describe('instanceColor', () => {
  it('is stable for the same id', () => {
    expect(instanceColor('abc')).toBe(instanceColor('abc'));
  });

  it('separates different ids', () => {
    expect(instanceColor('abc')).not.toBe(instanceColor('abd'));
  });

  it('emits a 6-digit hex color', () => {
    expect(instanceColor('some-annotation-id')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('annotationColor', () => {
  it('uses the class color in class mode, ignoring the annotation id', () => {
    expect(annotationColor('a1', 'c1', classes, 'class')).toBe('#ff0000');
    expect(annotationColor('a2', 'c1', classes, 'class')).toBe('#ff0000');
  });

  it('uses the instance color in instance mode, ignoring the class', () => {
    expect(annotationColor('a1', 'c1', classes, 'instance')).toBe(instanceColor('a1'));
    // Same class, different annotations -> different colors.
    expect(annotationColor('a1', 'c1', classes, 'instance')).not.toBe(
      annotationColor('a2', 'c1', classes, 'instance')
    );
  });
});

describe('alphaHex', () => {
  it('maps 0..1 onto a two-digit suffix', () => {
    expect(alphaHex(0)).toBe('00');
    expect(alphaHex(1)).toBe('ff');
    expect(alphaHex(0.5)).toBe('80');
  });

  it('clamps out-of-range opacity', () => {
    expect(alphaHex(-1)).toBe('00');
    expect(alphaHex(2)).toBe('ff');
  });
});

describe('hex6', () => {
  it('expands shorthand and drops existing alpha', () => {
    expect(hex6('#abc')).toBe('#aabbcc');
    expect(hex6('#aabbccdd')).toBe('#aabbcc');
    expect(hex6('#aabbcc')).toBe('#aabbcc');
  });
});
