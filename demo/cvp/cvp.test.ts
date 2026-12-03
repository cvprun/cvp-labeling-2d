import {describe, expect, it} from 'vitest';

import type {AnnotationRow, ClassRow, Sample} from '@cvprun/labeling-2d';

import {buildCvp, cvpFileName} from '~/cvp/build';
import {looksLikeCvp, parseCvpJson, parseCvpText} from '~/cvp/parse';
import {applyCvp} from '~/host/actions';
import {createStore, EMPTY_STATE, type DemoState} from '~/host/store';

function sample(id: string, name: string, over: Partial<Sample> = {}): Sample {
  return {
    id,
    dataset_id: 'local',
    name,
    sample_type: 'image',
    storage_key: name,
    mime_type: 'image/png',
    file_size: 3,
    width: 640,
    height: 480,
    duration: null,
    frame_count: null,
    metadata: {},
    status: 'unlabeled',
    created_by: 'local',
    created_at: 'c',
    updated_at: 'u',
    ...over,
  };
}

function cls(
  id: string,
  name: string,
  geometry_type: string,
  over: Partial<ClassRow> = {}
) {
  return {
    id,
    dataset_id: 'local',
    name,
    color: '#e5484d',
    geometry_type,
    hotkey: null,
    settings: {},
    sort_order: 0,
    created_at: 'c',
    updated_at: 'u',
    ...over,
  } satisfies ClassRow;
}

function row(
  sampleId: string,
  classId: string,
  geometry_type: string,
  geometry: unknown,
  over: Partial<AnnotationRow> = {}
): AnnotationRow {
  return {
    id: `${sampleId}-${geometry_type}`,
    sample_id: sampleId,
    class_id: classId,
    geometry_type,
    geometry,
    frame_index: null,
    track_id: null,
    is_locked: false,
    is_hidden: false,
    sort_order: 0,
    created_by: 'local',
    created_at: 'c',
    updated_at: 'u',
    ...over,
  };
}

const SKELETON = {
  nodes: ['nose', 'left_eye', 'right_eye'],
  edges: [
    [0, 1],
    [0, 2],
  ],
};

/** 2D 의 모든 도형. 키는 지오메트리 종류다. */
const GEOMETRIES: Record<string, unknown> = {
  rectangle: {x: 10, y: 20, width: 30, height: 40},
  rotated_rectangle: {x: 50, y: 60, width: 70, height: 20, rotation: 30},
  ellipse: {cx: 100, cy: 110, rx: 20, ry: 10, rotation: 15},
  polygon: {
    exterior: [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
    interiors: [
      [
        [10, 10],
        [20, 10],
        [20, 20],
      ],
    ],
  },
  polyline: {
    points: [
      [0, 0],
      [5, 5],
      [10, 0],
    ],
  },
  point: {x: 7, y: 8},
  keypoints: {
    nodes: [
      {name: 'nose', x: 1, y: 2, visibility: 2},
      {name: 'left_eye', x: 3, y: 4, visibility: 1},
      {name: 'right_eye', x: 5, y: 6, visibility: 0},
    ],
    edges: [
      [0, 1],
      [0, 2],
    ],
  },
  bitmap: {origin: [4, 5], data: 'eJxjYGBgAAAABAAB', width: 2, height: 2},
  classification: {},
};

const IMAGE = sample('s1', 'street.png');
const VIDEO = sample('s2', 'clip.mp4', {
  sample_type: 'video',
  mime_type: 'video/mp4',
  width: 1280,
  height: 720,
  duration: 2,
});
const CLASSES: ClassRow[] = [
  ...Object.keys(GEOMETRIES).map((g, i) =>
    cls(`c-${g}`, g, g, {
      sort_order: i,
      hotkey: i < 9 ? String(i + 1) : null,
      settings: g === 'keypoints' ? {skeleton: SKELETON} : {},
    })
  ),
];
const ANNOTATIONS: Record<string, AnnotationRow[]> = {
  s1: Object.entries(GEOMETRIES).map(([g, geometry]) =>
    row('s1', `c-${g}`, g, geometry, {
      is_locked: g === 'point',
      is_hidden: g === 'polyline',
    })
  ),
  s2: [
    row(
      's2',
      'c-rectangle',
      'rectangle',
      {x: 0, y: 0, width: 10, height: 10},
      {
        id: 'k0',
        frame_index: 0,
        track_id: 'track-1',
      }
    ),
    row(
      's2',
      'c-rectangle',
      'rectangle',
      {x: 40, y: 0, width: 10, height: 10},
      {
        id: 'k1',
        frame_index: 45,
        track_id: 'track-1',
      }
    ),
  ],
};
const NOW = new Date('2026-12-03T00:00:00Z');
const SOURCE = {samples: [IMAGE, VIDEO], classes: CLASSES, annotations: ANNOTATIONS};

describe('buildCvp', () => {
  it('writes samples with their media fields and classes with settings', () => {
    const cvp = buildCvp(SOURCE, {now: NOW});
    expect(cvp).toMatchObject({
      version: '1.0',
      exported_at: '2026-12-03T00:00:00.000Z',
      dataset: {id: 'local', name: 'cvp-labeling-2d'},
    });
    expect(cvp.samples).toEqual([
      {
        id: 's1',
        name: 'street.png',
        storage_key: 'street.png',
        mime_type: 'image/png',
        width: 640,
        height: 480,
        sample_type: 'image',
      },
      {
        id: 's2',
        name: 'clip.mp4',
        storage_key: 'clip.mp4',
        mime_type: 'video/mp4',
        width: 1280,
        height: 720,
        sample_type: 'video',
      },
    ]);
    expect(cvp.classes.find(c => c.name === 'keypoints')).toMatchObject({
      geometry_type: 'keypoints',
      settings: {skeleton: SKELETON},
      hotkey: '7',
    });
    expect(cvp.annotations).toHaveLength(Object.keys(GEOMETRIES).length + 2);
  });

  it('writes one sample only when asked', () => {
    const cvp = buildCvp(SOURCE, {sampleId: 's2', now: NOW});
    expect(cvp.samples.map(s => s.name)).toEqual(['clip.mp4']);
    expect(cvp.annotations.map(a => a.frame_index)).toEqual([0, 45]);
  });

  it('names the download after the sample', () => {
    expect(cvpFileName()).toBe('cvp.json');
    expect(cvpFileName('clip.mp4')).toBe('clip.cvp.json');
  });
});

describe('CVP round trip', () => {
  it('reads back every 2D shape and the video keyframes', () => {
    const text = JSON.stringify(buildCvp(SOURCE, {now: NOW}));
    const store = createStore<DemoState>({...EMPTY_STATE, samples: [IMAGE, VIDEO]});
    const result = applyCvp(store, parseCvpText(text));
    expect(result).toEqual({
      samples: 2,
      annotations: Object.keys(GEOMETRIES).length + 2,
      classes: CLASSES.length,
      unmatched: 0,
      invalid: 0,
    });

    const state = store.getState();
    const nameOf = new Map(state.classes.map(c => [c.id, c.name]));
    const strip = (r: AnnotationRow) => ({
      class: nameOf.get(r.class_id),
      geometry_type: r.geometry_type,
      geometry: r.geometry,
      frame_index: r.frame_index,
      track_id: r.track_id,
      is_locked: r.is_locked,
      is_hidden: r.is_hidden,
    });
    const original = (id: string) =>
      ANNOTATIONS[id].map(r => ({
        ...strip(r),
        class: CLASSES.find(c => c.id === r.class_id)?.name,
      }));
    expect(state.annotations.s1.map(strip)).toEqual(original('s1'));
    expect(state.annotations.s2.map(strip)).toEqual(original('s2'));

    const keypoints = state.classes.find(c => c.name === 'keypoints');
    expect(keypoints).toMatchObject({
      geometry_type: 'keypoints',
      settings: {skeleton: SKELETON},
      hotkey: '7',
    });
    expect(state.loadRevision).toBe(1);
  });

  it('keeps a class without a hotkey and gives one to a class from labeling', () => {
    const store = createStore<DemoState>({...EMPTY_STATE, samples: [IMAGE]});
    applyCvp(
      store,
      parseCvpJson({
        classes: [
          {name: 'none', hotkey: null},
          {name: 'labeling', color: '#123456'},
        ],
        annotations: [
          {
            sample_name: 'street.png',
            class_name: 'none',
            geometry_type: 'point',
            geometry: {x: 1, y: 2},
          },
          {
            sample_name: 'street.png',
            class_name: 'labeling',
            geometry_type: 'point',
            geometry: {x: 3, y: 4},
          },
        ],
      })
    );
    expect(store.getState().classes.map(c => [c.name, c.hotkey])).toEqual([
      ['none', null],
      ['labeling', '1'],
    ]);
  });

  it('keeps existing classes and counts labels without a sample', () => {
    const text = JSON.stringify(buildCvp(SOURCE, {now: NOW}));
    const existing = cls('mine', 'rectangle', 'rectangle', {color: '#000000'});
    const store = createStore<DemoState>({
      ...EMPTY_STATE,
      samples: [VIDEO],
      classes: [existing],
    });
    const result = applyCvp(store, parseCvpText(text));
    expect(result.unmatched).toBe(Object.keys(GEOMETRIES).length);
    expect(result.classes).toBe(0);
    expect(store.getState().annotations.s2.every(r => r.class_id === 'mine')).toBe(
      true
    );
  });
});

describe('parseCvpJson', () => {
  it('ignores unknown fields and reports bad lines', () => {
    const parsed = parseCvpJson({
      classes: [{name: 'a', color: 'red', settings: [1], hotkey: 'x', extra: 1}],
      samples: [{name: 'empty.png'}],
      annotations: [
        {
          sample_name: 'x.png',
          class_name: 'a',
          geometry_type: 'point',
          geometry: {x: 1, y: 2},
        },
        {sample_name: 'x.png', class_name: 'a', geometry_type: 'point'},
        'junk',
      ],
    });
    expect(parsed.classHints).toEqual({a: {}});
    expect(
      parseCvpJson({classes: [{name: 'b', hotkey: null}], annotations: []}).classHints
    ).toEqual({b: {hotkey: null}});
    expect(parsed.samples.map(s => [s.name, s.items.length])).toEqual([
      ['empty.png', 0],
      ['x.png', 1],
    ]);
    expect(parsed.diagnostics).toEqual([{code: 'badItem'}, {code: 'badItem'}]);
  });

  it('tells a manifest from other JSON', () => {
    expect(looksLikeCvp({annotations: []})).toBe(true);
    expect(looksLikeCvp({images: []})).toBe(false);
    expect(parseCvpText('{').diagnostics[0].code).toBe('manifestInvalid');
  });
});
