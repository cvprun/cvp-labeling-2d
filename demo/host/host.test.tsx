import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {EditorHostProvider, type Editor2DHost} from '@cvprun/labeling-2d';

import {addMedia, replaceAnnotations} from '~/host/actions';
import {createDemoHost} from '~/host/host';
import {createStore, EMPTY_STATE, type DemoState} from '~/host/store';

function setup() {
  const store = createStore<DemoState>(EMPTY_STATE);
  addMedia(store, [
    {
      file: new File(['png'], 'a.png'),
      kind: 'image',
      info: {width: 4, height: 3, duration: null},
    },
  ]);
  const host = createDemoHost(store);
  const wrapper = ({children}: {children: ReactNode}) => (
    <EditorHostProvider host={host}>{children}</EditorHostProvider>
  );
  return {store, host, wrapper, sampleId: store.getState().samples[0].id};
}

describe('demo host', () => {
  it('gives no optional bundles', () => {
    const {host} = setup();
    expect(host.issues).toBeUndefined();
    expect(host.tags).toBeUndefined();
    expect(host.sampleStatus).toBeUndefined();
  });

  it('hands the dropped file to the editor', async () => {
    const {host, sampleId} = setup();
    await expect(host.getSampleContent('local', sampleId)).resolves.toBeInstanceOf(
      File
    );
    await expect(host.getSampleContent('local', 'nope')).rejects.toThrow();
  });

  it('reads saved rows back and keeps the usage object while nothing changes', async () => {
    const {store, host, wrapper, sampleId} = setup();
    const {result, rerender} = renderHook(
      () => ({
        usage: host.useClassGeometryUsage('local', 'c'),
        rows: host.useAnnotations(sampleId).data,
      }),
      {wrapper}
    );
    const first = result.current.usage;
    rerender();
    expect(result.current.usage).toBe(first);

    act(() => {
      replaceAnnotations(store, sampleId, [
        {classId: 'c', geometryType: 'point', geometry: {x: 1, y: 1}},
      ]);
    });
    expect(result.current.usage.data).toEqual({point: 1});
    expect(result.current.rows).toHaveLength(1);
    await expect(host.useFetchAnnotations.call(host)(sampleId)).resolves.toHaveLength(
      1
    );
  });

  it('rejects a class name already in use with a readable error', async () => {
    const {host, wrapper} = setup();
    const {result} = renderHook(() => host.useCreateClass(), {wrapper});
    await result.current.mutateAsync({datasetId: 'local', name: 'cat'});
    await expect(
      result.current.mutateAsync({datasetId: 'local', name: 'Cat'})
    ).rejects.toThrow('같은 이름의 클래스가 있습니다.');
  });

  it('calls the mutate callbacks', () => {
    const {host, wrapper} = setup();
    const {result} = renderHook(() => host.useCreateClass(), {wrapper});
    const outcomes: string[] = [];
    const callbacks: Parameters<
      ReturnType<Editor2DHost['useCreateClass']>['mutate']
    >[1] = {
      onSuccess: row => outcomes.push(`ok:${row?.name}`),
      onError: () => outcomes.push('error'),
    };
    result.current.mutate({datasetId: 'local', name: 'dog'}, callbacks);
    result.current.mutate({datasetId: 'local', name: 'dog'}, callbacks);
    expect(outcomes).toEqual(['ok:dog', 'error']);
  });
});
