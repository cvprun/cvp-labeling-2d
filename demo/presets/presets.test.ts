import {describe, expect, it} from 'vitest';

import {BUILT_IN_PRESETS} from '~/presets';

describe('built-in keypoint presets', () => {
  it('offers the 2D templates only', () => {
    expect(BUILT_IN_PRESETS.length).toBeGreaterThan(0);
    expect(BUILT_IN_PRESETS.every(p => p.dimensions === 2)).toBe(true);
    expect(BUILT_IN_PRESETS.map(p => p.name)).toContain('COCO');
    expect(new Set(BUILT_IN_PRESETS.map(p => p.id)).size).toBe(BUILT_IN_PRESETS.length);
  });

  it.each(BUILT_IN_PRESETS.map(p => [p.name, p] as const))(
    '%s has distinct point names and edges between its points',
    (_name, preset) => {
      const names = preset.nodes.map(n => n.name);
      expect(new Set(names).size).toBe(names.length);
      for (const [from, to] of preset.edges) {
        expect(Number.isInteger(from) && Number.isInteger(to)).toBe(true);
        expect(from).toBeGreaterThanOrEqual(0);
        expect(to).toBeGreaterThanOrEqual(0);
        expect(from).toBeLessThan(preset.nodes.length);
        expect(to).toBeLessThan(preset.nodes.length);
        expect(from).not.toBe(to);
      }
    }
  );
});
