import {describe, expect, it} from 'vitest';

import {
  matchSkeletonPresetId,
  skeletonFromSettings,
  skeletonSettingsFromPreset,
} from '@/lib/keypoint-skeleton';
import type {KeypointPreset} from '@/types/dataset';

function makePreset(overrides: Partial<KeypointPreset> = {}): KeypointPreset {
  return {
    id: 'preset-1',
    project_id: 'proj-1',
    name: 'COCO',
    slug: null,
    description: null,
    dimensions: 2,
    nodes: [
      {name: 'nose', x: 0, y: 0},
      {name: 'left_eye', x: 1, y: 1},
    ],
    edges: [[0, 1]],
    color: '#FF3B30',
    point_size: 6,
    line_width: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('matchSkeletonPresetId', () => {
  it('returns null when the class has no skeleton settings', () => {
    expect(matchSkeletonPresetId({}, [makePreset()])).toBeNull();
    expect(matchSkeletonPresetId(undefined, [makePreset()])).toBeNull();
  });

  it('resolves by the stored presetId', () => {
    const preset = makePreset({id: 'preset-42'});
    const settings = skeletonSettingsFromPreset(preset);
    expect(matchSkeletonPresetId(settings, [preset])).toBe('preset-42');
  });

  it('falls back to joint-name matching when no presetId is stored', () => {
    const preset = makePreset({id: 'preset-7'});
    // Legacy settings without the presetId field.
    const settings = {
      skeleton: {
        nodes: preset.nodes.map(n => n.name),
        edges: preset.edges,
      },
    };
    expect(matchSkeletonPresetId(settings, [preset])).toBe('preset-7');
  });

  it('ignores a stale presetId that no longer exists and matches by shape', () => {
    const preset = makePreset({id: 'preset-current'});
    const settings = {
      skeleton: {
        nodes: preset.nodes.map(n => n.name),
        edges: preset.edges,
        presetId: 'preset-deleted',
      },
    };
    expect(matchSkeletonPresetId(settings, [preset])).toBe('preset-current');
  });

  it('returns null when no preset matches by id or joint names', () => {
    const settings = {
      skeleton: {nodes: ['head', 'tail'], edges: [[0, 1]]},
    };
    expect(matchSkeletonPresetId(settings, [makePreset()])).toBeNull();
  });
});

describe('skeletonSettingsFromPreset layout', () => {
  it('keeps the schematic joint positions of a preset', () => {
    const {skeleton} = skeletonSettingsFromPreset(makePreset());
    expect(skeleton.layout).toEqual([
      [0, 0],
      [1, 1],
    ]);
    // Round-trips back through the settings reader.
    expect(skeletonFromSettings({skeleton})?.layout).toEqual(skeleton.layout);
  });
});
