/**
 * 데모 앱의 host(docs/guides/host-port.md). 메모리 스토어를 `useSyncExternalStore` 로 읽는다. 모듈 상수다.
 * 선택 묶음(이슈 · 태그 · 작업 상태)은 주지 않는다(데모는 서버가 필요한 기능을 감춘다).
 */
import {useCallback, useMemo, useSyncExternalStore} from 'react';

import type {
  AnnotationRow,
  ClassInput,
  ClassRow,
  Editor2DHost,
  HostQuery,
  KeypointPreset,
  ReplaceAnnotationsItem,
} from '@cvprun/labeling-2d';

import {
  classGeometryUsage,
  createClass,
  LOCAL_USER_ID,
  replaceAnnotations,
  updateClass,
  type ClassError,
} from '~/host/actions';
import {useMemoryMutation} from '~/host/mutation';
import {demoStore, type DemoState, type Store} from '~/host/store';
import {i18n} from '~/i18n';
import {BUILT_IN_PRESETS} from '~/presets';

const EMPTY_ROWS: readonly AnnotationRow[] = [];
const WRITABLE = {writable: true, lockReason: null} as const;
const PRESETS: HostQuery<KeypointPreset[]> = {
  data: BUILT_IN_PRESETS as KeypointPreset[],
  isLoading: false,
};

/** 클래스 갈래를 편집기가 토스트로 띄울 오류로 바꾼다. */
function classError(error: ClassError): Error {
  return new Error(i18n.t(`classes.error.${error}`));
}

/** 라벨 그림은 쓸 곳이 없다. 받아서 버린다. */
function discardOverlay() {}
function noPrefetch() {}
function noRefresh() {
  return Promise.resolve();
}

/** `store` 를 읽는 host 를 만든다. 앱은 `DEMO_HOST`, 시험은 따로 만든 스토어로 부른다. */
export function createDemoHost(store: Store<DemoState>): Editor2DHost {
  function useDemo<T>(select: (state: DemoState) => T): T {
    return useSyncExternalStore(store.subscribe, () => select(store.getState()));
  }
  const fetchAnnotations = (sampleId: string) =>
    Promise.resolve(store.getState().annotations[sampleId] ?? []);
  const create = (vars: ClassInput & {datasetId: string; name: string}): ClassRow => {
    const result = createClass(store, vars);
    if (typeof result === 'string') throw classError(result);
    return result;
  };

  return {
    useSample(sampleId) {
      const sample = useDemo(s => s.samples.find(x => x.id === sampleId));
      return {data: sample, isLoading: false};
    },
    useSiblingSamples() {
      return {data: useDemo(s => s.samples), isLoading: false};
    },
    useAnnotations(sampleId) {
      const rows = useDemo(s => (sampleId ? s.annotations[sampleId] : undefined));
      return {data: (rows ?? EMPTY_ROWS) as AnnotationRow[], isLoading: false};
    },
    useReplaceAnnotations() {
      const replace = useCallback(
        ({sampleId, items}: {sampleId: string; items: ReplaceAnnotationsItem[]}) =>
          replaceAnnotations(store, sampleId, items),
        []
      );
      return useMemoryMutation(replace);
    },
    useWritable() {
      return WRITABLE;
    },
    useCurrentUserId() {
      return LOCAL_USER_ID;
    },
    useClasses() {
      return {data: useDemo(s => s.classes), isLoading: false};
    },
    useCreateClass() {
      return useMemoryMutation(create);
    },
    useUpdateClass(classId) {
      const update = useCallback(
        (input: ClassInput) => {
          if (!classId) return;
          const error = updateClass(store, classId, input);
          if (error) throw classError(error);
        },
        [classId]
      );
      return useMemoryMutation(update);
    },
    useClassGeometryUsage(_datasetId, classId) {
      const annotations = useDemo(s => s.annotations);
      return useMemo(
        () => ({
          data: classId ? classGeometryUsage(annotations, classId) : {},
          isLoading: false,
        }),
        [annotations, classId]
      );
    },
    useKeypointPresets() {
      return PRESETS;
    },
    useUploadSampleOverlay() {
      return useMemoryMutation(discardOverlay);
    },
    useSampleThumbnailUrl(sample) {
      return useDemo(s => (sample ? (s.thumbnails[sample.id] ?? null) : null));
    },
    useFetchAnnotations() {
      return fetchAnnotations;
    },
    usePrefetchNeighbor() {
      return noPrefetch;
    },
    useRefreshAnnotations() {
      return noRefresh;
    },
    getSampleContent(_datasetId, sampleId) {
      const file = store.getState().files[sampleId];
      return file
        ? Promise.resolve(file)
        : Promise.reject(new Error(`원본이 없습니다: ${sampleId}`));
    },
    saveErrorKind() {
      return 'failed';
    },
    errorText(error) {
      return error instanceof Error ? error.message : String(error);
    },
  };
}

export const DEMO_HOST = createDemoHost(demoStore);
