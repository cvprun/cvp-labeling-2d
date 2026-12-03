import {describe, expect, it} from 'vitest';

import {editableGeometries} from '@/lib/class-geometry';
import type {ClassGeometryType} from '@/types/dataset';

const IMAGE: ClassGeometryType[] = [
  'any',
  'rectangle',
  'polygon',
  'polyline',
  'point',
  'keypoints',
  'bitmap',
];

describe('editableGeometries', () => {
  it('keeps the current geometry only while usage is unknown', () => {
    expect(editableGeometries('any', undefined, IMAGE)).toEqual(['any']);
    expect(editableGeometries('any', null, IMAGE)).toEqual(['any']);
  });

  it('opens every non-keypoint geometry for a class without annotations', () => {
    expect(editableGeometries('any', {}, IMAGE)).toEqual([
      'any',
      'rectangle',
      'polygon',
      'polyline',
      'point',
      'bitmap',
    ]);
  });

  it('narrows only to the geometry every annotation already uses', () => {
    expect(editableGeometries('any', {polygon: 794}, IMAGE)).toEqual([
      'any',
      'polygon',
    ]);
  });

  it('ignores geometries counted as zero', () => {
    expect(editableGeometries('any', {polygon: 3, rectangle: 0}, IMAGE)).toEqual([
      'any',
      'polygon',
    ]);
  });

  it('allows only widening when annotations mix geometries', () => {
    expect(editableGeometries('polygon', {polygon: 2, rectangle: 1}, IMAGE)).toEqual([
      'any',
      'polygon',
    ]);
    expect(editableGeometries('any', {polygon: 2, rectangle: 1}, IMAGE)).toEqual([
      'any',
    ]);
  });

  it('locks keypoint classes', () => {
    expect(editableGeometries('keypoints', {}, IMAGE)).toEqual(['keypoints']);
  });

  it('keeps the current geometry even when the modality list lacks it', () => {
    expect(editableGeometries('ellipse', {}, ['any', 'rectangle'])).toEqual([
      'ellipse',
      'any',
      'rectangle',
    ]);
  });
});
