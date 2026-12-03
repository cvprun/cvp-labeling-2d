/**
 * host 포트를 앱의 데이터 훅과 같은 이름의 훅으로 부른다. 편집기 코드는 이 파일만 가져온다. 이름이 `use` 로
 * 시작하므로 훅 규칙 lint 가 그대로 적용된다.
 */
import {useHost} from '@/host/context';
import type {Editor2DHost, ThumbnailTarget} from '@/host/host';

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

export function useUpdateSample(sampleId: string | undefined) {
  return useHost().useUpdateSample(sampleId);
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

export function useTagMetas(datasetId: string | undefined) {
  return useHost().useTagMetas(datasetId);
}

export function useCreateTagMeta() {
  return useHost().useCreateTagMeta();
}

export function useUpdateTagMeta(tagMetaId: string | undefined) {
  return useHost().useUpdateTagMeta(tagMetaId);
}

export function useSampleTags(sampleId: string | undefined) {
  return useHost().useSampleTags(sampleId);
}

export function useUpsertSampleTag() {
  return useHost().useUpsertSampleTag();
}

export function useRemoveSampleTag() {
  return useHost().useRemoveSampleTag();
}

export function useAnnotationTags(annotationId: string | undefined) {
  return useHost().useAnnotationTags(annotationId);
}

export function useUpsertAnnotationTag() {
  return useHost().useUpsertAnnotationTag();
}

export function useRemoveAnnotationTag() {
  return useHost().useRemoveAnnotationTag();
}

export function useSampleIssues(sampleId: string | undefined) {
  return useHost().useSampleIssues(sampleId);
}

export function useIssueComments(issueId: string | undefined) {
  return useHost().useIssueComments(issueId);
}

export function useCreateIssue() {
  return useHost().useCreateIssue();
}

export function useUpdateIssueStatus() {
  return useHost().useUpdateIssueStatus();
}

export function useDeleteIssue() {
  return useHost().useDeleteIssue();
}

export function useAddIssueComment() {
  return useHost().useAddIssueComment();
}

export function useDeleteIssueComment() {
  return useHost().useDeleteIssueComment();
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
