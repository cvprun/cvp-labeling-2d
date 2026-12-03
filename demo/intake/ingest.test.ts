import {describe, expect, it, vi} from 'vitest';

import {buildCvp} from '~/cvp/build';
import {createClass, replaceAnnotations} from '~/host/actions';
import {createStore, EMPTY_STATE, type DemoState} from '~/host/store';
import {ingestFiles, type ReadMediaInfo} from '~/intake/ingest';

/** 파일을 풀지 않고 정한 크기를 돌려준다(jsdom 은 이미지 · 동영상을 풀지 못한다). */
const readInfo: ReadMediaInfo = (file, kind) =>
  file.name.startsWith('broken')
    ? Promise.reject(new Error('decode'))
    : Promise.resolve(
        kind === 'image'
          ? {width: 640, height: 480, duration: null}
          : {width: 1280, height: 720, duration: 2.5}
      );

function png(name: string) {
  return new File(['png'], name, {type: 'image/png'});
}

describe('ingestFiles', () => {
  it('adds images and videos as samples with the upload fields of labeling', async () => {
    const store = createStore<DemoState>(EMPTY_STATE);
    const summary = await ingestFiles(
      store,
      [png('a.png'), new File(['mp4'], 'clip.mp4'), new File(['x'], 'notes.txt')],
      readInfo
    );
    expect(summary).toMatchObject({added: 2, duplicates: [], cvp: null});
    expect(summary.skipped).toEqual([{file: 'notes.txt', reason: 'unsupported'}]);
    const [image, video] = store.getState().samples;
    expect(image).toMatchObject({
      name: 'a.png',
      sample_type: 'image',
      mime_type: 'image/png',
      width: 640,
      height: 480,
      duration: null,
      frame_count: null,
      metadata: {},
      status: 'unlabeled',
    });
    expect(video).toMatchObject({
      name: 'clip.mp4',
      sample_type: 'video',
      mime_type: 'video/mp4',
      width: 1280,
      height: 720,
      duration: 2.5,
      frame_count: null,
      metadata: {},
    });
    expect(store.getState().files[image.id].name).toBe('a.png');
  });

  it('skips files it cannot read and names already in use', async () => {
    const store = createStore<DemoState>(EMPTY_STATE);
    await ingestFiles(store, [png('a.png')], readInfo);
    const summary = await ingestFiles(
      store,
      [png('A.png'), png('broken.png'), png('b.png')],
      readInfo
    );
    expect(summary.added).toBe(1);
    expect(summary.duplicates).toEqual(['A.png']);
    expect(summary.skipped).toEqual([{file: 'broken.png', reason: 'readFailed'}]);
  });

  it('resumes from an export dropped before its source files', async () => {
    const first = createStore<DemoState>(EMPTY_STATE);
    await ingestFiles(first, [png('a.png')], readInfo);
    const cls = createClass(first, {
      name: 'person',
      color: '#ff0000',
      geometryType: 'rectangle',
      hotkey: '1',
    });
    if (typeof cls === 'string') throw new Error(cls);
    const sample = first.getState().samples[0];
    replaceAnnotations(first, sample.id, [
      {
        classId: cls.id,
        geometryType: 'rectangle',
        geometry: {x: 1, y: 2, width: 30, height: 40},
      },
    ]);
    const exported = JSON.stringify(buildCvp(first.getState()));

    const second = createStore<DemoState>(EMPTY_STATE);
    const resumed = await ingestFiles(
      second,
      [new File([exported], 'cvp.json'), png('a.png')],
      readInfo
    );
    expect(resumed.cvp).toMatchObject({samples: 1, annotations: 1, classes: 1});
    const state = second.getState();
    expect(state.classes[0]).toMatchObject({
      name: 'person',
      color: '#ff0000',
      geometry_type: 'rectangle',
      hotkey: '1',
    });
    expect(state.annotations[state.samples[0].id]).toEqual([
      expect.objectContaining({
        class_id: state.classes[0].id,
        geometry_type: 'rectangle',
        geometry: {x: 1, y: 2, width: 30, height: 40},
      }),
    ]);
  });

  it('reports a JSON file that is not a CVP manifest', async () => {
    const store = createStore<DemoState>(EMPTY_STATE);
    const read = vi.fn(readInfo);
    const summary = await ingestFiles(
      store,
      [new File(['{"a":1}'], 'other.json'), new File(['{'], 'broken.json')],
      read
    );
    expect(summary.skipped).toEqual([
      {file: 'other.json', reason: 'notCvp'},
      {file: 'broken.json', reason: 'notCvp'},
    ]);
    expect(read).not.toHaveBeenCalled();
  });
});
