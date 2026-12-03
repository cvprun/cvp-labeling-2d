import {describe, expect, it} from 'vitest';

import {
  renderAnnotationOverlay,
  type OverlayAnnotation,
} from '@/lib/annotation-overlay';
import type {ClassDef} from '@/types/dataset';

const classes = [{id: 'c1', color: '#ff0000', name: 'car'}] as ClassDef[];

const baseOpts = {
  imageSize: {width: 1600, height: 900},
  classes,
  objectOpacity: 0.3,
  fillMode: 'fill' as const,
  colorMode: 'class' as const,
};

const rect: OverlayAnnotation = {
  id: 'a1',
  classId: 'c1',
  geometryType: 'rectangle',
  geometry: {x: 10, y: 10, width: 100, height: 50},
};

describe('renderAnnotationOverlay', () => {
  it('scales the longest edge down to the cap and keeps the aspect ratio', () => {
    const canvas = renderAnnotationOverlay([rect], baseOpts);
    expect(canvas).not.toBeNull();
    // 1600x900 capped at 512 wide -> 512x288, matching the source 16:9 so the
    // overlay lines up with the thumbnail under the same object-fit.
    expect(canvas?.width).toBe(512);
    expect(canvas?.height).toBe(288);
  });

  it('honours an explicit maxSize', () => {
    const canvas = renderAnnotationOverlay([rect], {...baseOpts, maxSize: 100});
    expect(canvas?.width).toBe(100);
    expect(canvas?.height).toBe(56);
  });

  it('never scales a small image up', () => {
    const canvas = renderAnnotationOverlay([rect], {
      ...baseOpts,
      imageSize: {width: 120, height: 80},
    });
    expect(canvas?.width).toBe(120);
    expect(canvas?.height).toBe(80);
  });

  it('returns null when there is nothing to draw', () => {
    expect(renderAnnotationOverlay([], baseOpts)).toBeNull();
  });

  it('returns null when the image size is unknown', () => {
    expect(
      renderAnnotationOverlay([rect], {...baseOpts, imageSize: {width: 0, height: 0}})
    ).toBeNull();
  });

  it('returns null when every annotation is unpaintable on a 2D thumbnail', () => {
    // A label-only class has nothing to draw; an overlay of nothing must read
    // as "no overlay" so the caller clears the stored one.
    const label: OverlayAnnotation = {
      id: 'a2',
      classId: 'c1',
      geometryType: 'classification',
      geometry: {},
    };
    expect(renderAnnotationOverlay([label], baseOpts)).toBeNull();
  });

  it('skips degenerate geometry but still draws its valid neighbours', () => {
    const emptyPolygon: OverlayAnnotation = {
      id: 'a3',
      classId: 'c1',
      geometryType: 'polygon',
      geometry: {exterior: [[0, 0]]},
    };
    expect(renderAnnotationOverlay([emptyPolygon], baseOpts)).toBeNull();
    expect(renderAnnotationOverlay([emptyPolygon, rect], baseOpts)).not.toBeNull();
  });
});
