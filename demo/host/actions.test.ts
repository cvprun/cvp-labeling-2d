import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  addMedia,
  classGeometryUsage,
  clearAll,
  closeSample,
  createClass,
  markExported,
  openSample,
  replaceAnnotations,
  updateClass,
} from '~/host/actions';
import {createStore, EMPTY_STATE, type DemoState} from '~/host/store';

const IMAGE_INFO = {width: 4, height: 3, duration: null};

function storeWith(names: string[]) {
  const store = createStore<DemoState>(EMPTY_STATE);
  addMedia(
    store,
    names.map(name => ({
      file: new File(['x'], name),
      kind: 'image' as const,
      info: IMAGE_INFO,
    }))
  );
  return store;
}

describe('demo actions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens and closes samples, ignoring unknown ids', () => {
    const store = storeWith(['a.png', 'b.png']);
    const [a] = store.getState().samples;
    expect(store.getState().openSampleId).toBeNull();
    openSample(store, a.id);
    expect(store.getState().openSampleId).toBe(a.id);
    openSample(store, 'nope');
    expect(store.getState().openSampleId).toBe(a.id);
    closeSample(store);
    expect(store.getState().openSampleId).toBeNull();
  });

  it('saves the rows the editor sends and marks unexported work', () => {
    const store = storeWith(['a.png']);
    const [a] = store.getState().samples;
    const rows = replaceAnnotations(store, a.id, [
      {classId: 'c', geometryType: 'point', geometry: {x: 1, y: 2}},
      {
        classId: 'c',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 1, height: 1},
        frameIndex: 3,
        trackId: 't',
        isLocked: true,
      },
    ]);
    expect(
      rows.map(r => [r.sort_order, r.sample_id, r.frame_index, r.track_id])
    ).toEqual([
      [0, a.id, null, null],
      [1, a.id, 3, 't'],
    ]);
    expect(rows[1]).toMatchObject({
      is_locked: true,
      is_hidden: false,
      created_by: 'local',
    });
    const state = store.getState();
    expect(state.annotations[a.id]).toBe(rows);
    expect(state.samples[0].updated_at > a.updated_at).toBe(true);
    expect(state.dirtySinceExport).toBe(true);
    markExported(store);
    expect(store.getState().dirtySinceExport).toBe(false);
    expect(() => replaceAnnotations(store, 'nope', [])).toThrow();
  });

  it('creates and updates classes with unique names', () => {
    const store = createStore<DemoState>(EMPTY_STATE);
    const person = createClass(store, {
      name: ' person ',
      geometryType: 'keypoints',
      hotkey: '1',
      settings: {skeleton: {nodes: ['a'], edges: []}},
    });
    if (typeof person === 'string') throw new Error(person);
    expect(person).toMatchObject({
      name: 'person',
      geometry_type: 'keypoints',
      hotkey: '1',
      sort_order: 0,
      settings: {skeleton: {nodes: ['a'], edges: []}},
    });
    expect(createClass(store, {name: 'PERSON'})).toBe('duplicateName');
    expect(createClass(store, {name: '  '})).toBe('emptyName');
    const car = createClass(store, {name: 'car'});
    if (typeof car === 'string') throw new Error(car);
    expect(car).toMatchObject({geometry_type: 'any', hotkey: null, sort_order: 1});

    expect(updateClass(store, car.id, {name: 'Person'})).toBe('duplicateName');
    expect(updateClass(store, car.id, {color: '#00ff00', hotkey: '2'})).toBeNull();
    expect(store.getState().classes[1]).toMatchObject({
      name: 'car',
      color: '#00ff00',
      hotkey: '2',
    });
  });

  it('counts class usage by geometry', () => {
    const store = storeWith(['a.png', 'b.png']);
    const [a, b] = store.getState().samples;
    replaceAnnotations(store, a.id, [
      {classId: 'c', geometryType: 'polygon', geometry: {exterior: []}},
      {classId: 'c', geometryType: 'polygon', geometry: {exterior: []}},
    ]);
    replaceAnnotations(store, b.id, [
      {classId: 'c', geometryType: 'bitmap', geometry: {}},
      {classId: 'other', geometryType: 'point', geometry: {x: 0, y: 0}},
    ]);
    expect(classGeometryUsage(store.getState().annotations, 'c')).toEqual({
      polygon: 2,
      bitmap: 1,
    });
  });

  it('keeps image thumbnails and frees them when clearing', () => {
    const create = vi.fn((file: File) => `blob:${file.name}`);
    const revoke = vi.fn();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {createObjectURL: create, revokeObjectURL: revoke})
    );
    const store = createStore<DemoState>(EMPTY_STATE);
    addMedia(store, [
      {file: new File(['x'], 'a.png'), kind: 'image', info: IMAGE_INFO},
      {
        file: new File(['x'], 'clip.mp4'),
        kind: 'video',
        info: {width: 8, height: 6, duration: 1},
      },
    ]);
    const [image, video] = store.getState().samples;
    expect(store.getState().thumbnails).toEqual({[image.id]: 'blob:a.png'});
    expect(store.getState().thumbnails[video.id]).toBeUndefined();

    clearAll(store);
    expect(revoke).toHaveBeenCalledWith('blob:a.png');
    expect(store.getState()).toEqual({...EMPTY_STATE, loadRevision: 1});
  });
});
