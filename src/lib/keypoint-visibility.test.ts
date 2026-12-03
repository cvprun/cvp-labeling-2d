import {describe, expect, it} from 'vitest';

import {cycleVisibility, nodeVisibility} from '@/lib/keypoint-visibility';

describe('nodeVisibility', () => {
  it('returns the visibility field when present', () => {
    expect(nodeVisibility({visibility: 0})).toBe(0);
    expect(nodeVisibility({visibility: 1})).toBe(1);
    expect(nodeVisibility({visibility: 2})).toBe(2);
  });

  it('falls back to the legacy visible flag (true→2, false→1)', () => {
    expect(nodeVisibility({visible: true})).toBe(2);
    expect(nodeVisibility({visible: false})).toBe(1);
  });

  it('prefers visibility over legacy visible when both are set', () => {
    expect(nodeVisibility({visibility: 0, visible: true})).toBe(0);
  });

  it('defaults to visible when neither field is set', () => {
    expect(nodeVisibility({})).toBe(2);
  });
});

describe('cycleVisibility', () => {
  it('cycles visible → occluded → absent → visible', () => {
    expect(cycleVisibility(2)).toBe(1);
    expect(cycleVisibility(1)).toBe(0);
    expect(cycleVisibility(0)).toBe(2);
  });
});
