/**
 * host 포트를 앱의 데이터 훅과 같은 이름의 훅으로 부른다. 편집기 코드는 이 파일만 가져온다. 이름이 `use` 로
 * 시작하므로 훅 규칙 lint 가 그대로 적용된다.
 */
import {useHost} from '@/host/context';
import type {
  Editor2DHost,
  Editor2DIssuesFeature,
  Editor2DTagsFeature,
  HostMutation,
  HostQuery,
  ThumbnailTarget,
} from '@/host/host';
import type {SampleStatus} from '@/types/dataset';

/**
 * 묶음이 없을 때의 결과. 모듈 상수다(렌더마다 새 값이면 그 값에 걸린 effect 가 되풀이된다). host 는 편집기가
 * 떠 있는 동안 바뀌지 않으므로 묶음의 있고 없음도 렌더마다 같다(훅을 부르는 순서가 바뀌지 않는다).
 */
const EMPTY: never[] = [];
const EMPTY_LIST: HostQuery<never[]> = {data: EMPTY, isLoading: false};
const NOOP_MUTATION: HostMutation<never, never> = {
  mutate: () => {},
  mutateAsync: () => Promise.resolve(undefined as never),
  isPending: false,
};

/** host 가 준 선택 묶음(docs/guides/host-port.md "선택 묶음"). */
export interface Editor2DHostFeatures {
  issues: boolean;
  tags: boolean;
  sampleStatus: boolean;
}

export function useHostFeatures(): Editor2DHostFeatures {
  const host = useHost();
  return {
    issues: host.issues !== undefined,
    tags: host.tags !== undefined,
    sampleStatus: host.sampleStatus !== undefined,
  };
}

export function useSample(sampleId: string | undefined) {
  return useHost().useSample(sampleId);
}

export function useSiblingSamples(datasetId: string | undefined) {
  return useHost().useSiblingSamples(datasetId);
}

export function useAnnotations(sampleId: string | undefined) {
  return useHost().useAnnotations(sampleId);
}

export function useReplaceAnnotations() {
  return useHost().useReplaceAnnotations();
}

/** 샘플의 작업 상태를 바꾼다. `sampleStatus` 묶음이 없으면 아무것도 하지 않는다. */
export function useUpdateSampleStatus(
  sampleId: string | undefined
): HostMutation<{status: SampleStatus}> {
  const feature = useHost().sampleStatus;
  return feature ? feature.useUpdateSampleStatus(sampleId) : NOOP_MUTATION;
}

export function useWritable(datasetId: string | undefined) {
  return useHost().useWritable(datasetId);
}

export function useCurrentUserId() {
  return useHost().useCurrentUserId();
}

export function useClasses(datasetId: string | undefined) {
  return useHost().useClasses(datasetId);
}

export function useCreateClass() {
  return useHost().useCreateClass();
}

export function useUpdateClass(classId: string | undefined) {
  return useHost().useUpdateClass(classId);
}

export function useClassGeometryUsage(
  datasetId: string | undefined,
  classId: string | undefined
) {
  return useHost().useClassGeometryUsage(datasetId, classId);
}

export function useKeypointPresets(projectId: string | undefined) {
  return useHost().useKeypointPresets(projectId);
}

// 태그 묶음. 없으면 빈 목록 · 아무 일도 하지 않는 변경.
export function useTagMetas(
  datasetId: string | undefined
): ReturnType<Editor2DTagsFeature['useTagMetas']> {
  const feature = useHost().tags;
  return feature ? feature.useTagMetas(datasetId) : EMPTY_LIST;
}

export function useCreateTagMeta(): ReturnType<
  Editor2DTagsFeature['useCreateTagMeta']
> {
  const feature = useHost().tags;
  return feature ? feature.useCreateTagMeta() : NOOP_MUTATION;
}

export function useUpdateTagMeta(
  tagMetaId: string | undefined
): ReturnType<Editor2DTagsFeature['useUpdateTagMeta']> {
  const feature = useHost().tags;
  return feature ? feature.useUpdateTagMeta(tagMetaId) : NOOP_MUTATION;
}

export function useSampleTags(
  sampleId: string | undefined
): ReturnType<Editor2DTagsFeature['useSampleTags']> {
  const feature = useHost().tags;
  return feature ? feature.useSampleTags(sampleId) : EMPTY_LIST;
}

export function useUpsertSampleTag(): ReturnType<
  Editor2DTagsFeature['useUpsertSampleTag']
> {
  const feature = useHost().tags;
  return feature ? feature.useUpsertSampleTag() : NOOP_MUTATION;
}

export function useRemoveSampleTag(): ReturnType<
  Editor2DTagsFeature['useRemoveSampleTag']
> {
  const feature = useHost().tags;
  return feature ? feature.useRemoveSampleTag() : NOOP_MUTATION;
}

export function useAnnotationTags(
  annotationId: string | undefined
): ReturnType<Editor2DTagsFeature['useAnnotationTags']> {
  const feature = useHost().tags;
  return feature ? feature.useAnnotationTags(annotationId) : EMPTY_LIST;
}

export function useUpsertAnnotationTag(): ReturnType<
  Editor2DTagsFeature['useUpsertAnnotationTag']
> {
  const feature = useHost().tags;
  return feature ? feature.useUpsertAnnotationTag() : NOOP_MUTATION;
}

export function useRemoveAnnotationTag(): ReturnType<
  Editor2DTagsFeature['useRemoveAnnotationTag']
> {
  const feature = useHost().tags;
  return feature ? feature.useRemoveAnnotationTag() : NOOP_MUTATION;
}

// 이슈 묶음. 없으면 빈 목록 · 아무 일도 하지 않는 변경.
export function useSampleIssues(
  sampleId: string | undefined
): ReturnType<Editor2DIssuesFeature['useSampleIssues']> {
  const feature = useHost().issues;
  return feature ? feature.useSampleIssues(sampleId) : EMPTY_LIST;
}

export function useIssueComments(
  issueId: string | undefined
): ReturnType<Editor2DIssuesFeature['useIssueComments']> {
  const feature = useHost().issues;
  return feature ? feature.useIssueComments(issueId) : EMPTY_LIST;
}

export function useCreateIssue(): ReturnType<Editor2DIssuesFeature['useCreateIssue']> {
  const feature = useHost().issues;
  return feature ? feature.useCreateIssue() : NOOP_MUTATION;
}

export function useUpdateIssueStatus(): ReturnType<
  Editor2DIssuesFeature['useUpdateIssueStatus']
> {
  const feature = useHost().issues;
  return feature ? feature.useUpdateIssueStatus() : NOOP_MUTATION;
}

export function useDeleteIssue(): ReturnType<Editor2DIssuesFeature['useDeleteIssue']> {
  const feature = useHost().issues;
  return feature ? feature.useDeleteIssue() : NOOP_MUTATION;
}

export function useAddIssueComment(): ReturnType<
  Editor2DIssuesFeature['useAddIssueComment']
> {
  const feature = useHost().issues;
  return feature ? feature.useAddIssueComment() : NOOP_MUTATION;
}

export function useDeleteIssueComment(): ReturnType<
  Editor2DIssuesFeature['useDeleteIssueComment']
> {
  const feature = useHost().issues;
  return feature ? feature.useDeleteIssueComment() : NOOP_MUTATION;
}

export function useUploadSampleOverlay() {
  return useHost().useUploadSampleOverlay();
}

export function useSampleThumbnailUrl(
  sample: ThumbnailTarget | null | undefined,
  width: number
) {
  return useHost().useSampleThumbnailUrl(sample, width);
}

export function useFetchAnnotations() {
  return useHost().useFetchAnnotations();
}

export function usePrefetchNeighbor() {
  return useHost().usePrefetchNeighbor();
}

export function useRefreshAnnotations() {
  return useHost().useRefreshAnnotations();
}

/**
 * 훅이 아닌 host 함수(원본 읽기, 오류 갈래 · 문구). host 는 모듈 상수라 effect 의
 * 의존성에 넣어도 다시 돌지 않는다.
 */
export function useHostFunctions(): Pick<
  Editor2DHost,
  'getSampleContent' | 'saveErrorKind' | 'errorText'
> {
  const host = useHost();
  return {
    getSampleContent: host.getSampleContent,
    saveErrorKind: host.saveErrorKind,
    errorText: host.errorText,
  };
}
