import {describe, expect, it} from 'vitest';

import {
  isClockwise,
  pointInPolygon,
  pointInRing,
  ringArea,
  signedRingArea,
} from '@/lib/geometry';

const unitSquare: Array<[number, number]> = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];

const innerSquare: Array<[number, number]> = [
  [3, 3],
  [7, 3],
  [7, 7],
  [3, 7],
];

describe('geometry', () => {
  describe('pointInRing', () => {
    it('returns true for interior point', () => {
      expect(pointInRing(unitSquare, 5, 5)).toBe(true);
    });

    it('returns false for outside point', () => {
      expect(pointInRing(unitSquare, 20, 5)).toBe(false);
    });
  });

  describe('pointInPolygon', () => {
    it('treats interior rings as holes', () => {
      expect(pointInPolygon(unitSquare, [innerSquare], 5, 5)).toBe(false);
      expect(pointInPolygon(unitSquare, [innerSquare], 1, 1)).toBe(true);
    });

    it('behaves like pointInRing when no interiors', () => {
      expect(pointInPolygon(unitSquare, undefined, 5, 5)).toBe(true);
    });
  });

  describe('ringArea', () => {
    it('computes absolute ring area', () => {
      expect(ringArea(unitSquare)).toBe(100);
    });
  });

  describe('signedRingArea / isClockwise', () => {
    it('returns positive for clockwise winding (screen coords)', () => {
      // [0,0] → [10,0] → [10,10] → [0,10] in screen coords (y-down) is CW
      expect(signedRingArea(unitSquare)).toBeGreaterThan(0);
      expect(isClockwise(unitSquare)).toBe(true);
    });

    it('returns negative for counter-clockwise winding', () => {
      const ccw: Array<[number, number]> = [
        [0, 0],
        [0, 10],
        [10, 10],
        [10, 0],
      ];
      expect(signedRingArea(ccw)).toBeLessThan(0);
      expect(isClockwise(ccw)).toBe(false);
    });
  });
});
