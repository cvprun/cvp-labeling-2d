import type {HostMutation, Editor2DHost} from '@/host/host';

/**
 * 시험 · 스토리용 가짜 host. 기본값은 빈 데이터이고 저장은 성공한다. 선택 묶음(이슈 · 태그 · 작업 상태)은 모두
 * 준다. 바꿀 항목만 `overrides` 로 주고, 묶음을 끄려면 `{issues: undefined}` 처럼 준다. 기본 데이터는 모듈 상수다. 렌더마다 새 배열을 돌려주면 그 값에 걸린 effect(`loadAnnotations` 등)가 되풀이된다.
 */
const EMPTY: never[] = [];
const EMPTY_LIST = {data: EMPTY, isLoading: false};
const NO_DATA = {data: undefined, isLoading: false};
const NO_USAGE = {data: {}, isLoading: false};
const IDLE_MUTATION: HostMutation<never, never> = {
  mutate: () => {},
  mutateAsync: () => Promise.resolve(undefined as never),
  isPending: false,
};
const WRITABLE = {writable: true, lockReason: null};
const NOOP = () => {};
const FETCH_NONE = () => Promise.resolve(EMPTY);
const REFRESH = () => Promise.resolve();

export function createFakeHost(overrides: Partial<Editor2DHost> = {}): Editor2DHost {
  return {
    useSample: () => NO_DATA,
    useSiblingSamples: () => EMPTY_LIST,
    useAnnotations: () => EMPTY_LIST,
    useReplaceAnnotations: () => IDLE_MUTATION,
    useWritable: () => WRITABLE,
    useCurrentUserId: () => 'user-1',
    useClasses: () => EMPTY_LIST,
    useCreateClass: () => IDLE_MUTATION,
    useUpdateClass: () => IDLE_MUTATION,
    useClassGeometryUsage: () => NO_USAGE,
    useKeypointPresets: () => EMPTY_LIST,
    useUploadSampleOverlay: () => IDLE_MUTATION,
    useSampleThumbnailUrl: () => null,
    useFetchAnnotations: () => FETCH_NONE,
    usePrefetchNeighbor: () => NOOP,
    useRefreshAnnotations: () => REFRESH,
    getSampleContent: () => Promise.resolve(new Blob()),
    saveErrorKind: () => 'failed',
    errorText: error => (error instanceof Error ? error.message : String(error)),
    issues: {
      useSampleIssues: () => EMPTY_LIST,
      useIssueComments: () => EMPTY_LIST,
      useCreateIssue: () => IDLE_MUTATION,
      useUpdateIssueStatus: () => IDLE_MUTATION,
      useDeleteIssue: () => IDLE_MUTATION,
      useAddIssueComment: () => IDLE_MUTATION,
      useDeleteIssueComment: () => IDLE_MUTATION,
    },
    tags: {
      useTagMetas: () => EMPTY_LIST,
      useCreateTagMeta: () => IDLE_MUTATION,
      useUpdateTagMeta: () => IDLE_MUTATION,
      useSampleTags: () => EMPTY_LIST,
      useUpsertSampleTag: () => IDLE_MUTATION,
      useRemoveSampleTag: () => IDLE_MUTATION,
      useAnnotationTags: () => EMPTY_LIST,
      useUpsertAnnotationTag: () => IDLE_MUTATION,
      useRemoveAnnotationTag: () => IDLE_MUTATION,
    },
    sampleStatus: {useUpdateSampleStatus: () => IDLE_MUTATION},
    ...overrides,
  };
}
