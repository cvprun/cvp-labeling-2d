import type {DatasetLockReason, ReplaceAnnotationsItem} from '@/types/annotation';
import type {
  AnnotationRow,
  AnnotationTag,
  ClassGeometryType,
  ClassRow,
  Issue,
  IssueComment,
  IssueStatus,
  KeypointPreset,
  Sample,
  SampleStatus,
  SampleTag,
  TagApplicableTo,
  TagMeta,
  TagValueType,
} from '@/types/dataset';

/**
 * 2D 편집기의 host 포트(docs/guides/editor-boundary.md "host 포트"). 편집기가 앱에서 받는 것은
 * 이것뿐이다. 항목은 앱의 데이터 훅과 같은 이름 · 모양이고, 앱은 지금의 훅을 묶어 준다. 편집기 코드는
 * `host/hooks.ts` 의 같은 이름 훅을 부른다.
 *
 * 훅을 돌려받는 항목은 메서드 꼴로 적는다. 메서드의 인자는 양방향으로 맞춰 보므로 앱 훅의 인자 타입과 이
 * 파일의 타입이 한쪽으로만 맞아도 묶을 수 있다.
 */

export interface HostQuery<T> {
  data: T | undefined;
  isLoading: boolean;
}

/** `mutate` 의 콜백. TanStack Query 의 `MutateOptions` 와 같은 이름이다. */
export interface HostMutateOptions<R> {
  onSuccess?: (data: R) => void;
  onError?: (error: unknown) => void;
}

export interface HostMutation<V, R = unknown> {
  mutate(vars: V, options?: HostMutateOptions<R>): void;
  mutateAsync(vars: V): Promise<R>;
  isPending: boolean;
}

/** 저장 실패의 갈래. */
export type SaveErrorKind = 'conflict' | 'locked' | 'failed';

export interface ClassInput {
  name?: string;
  color?: string;
  geometryType?: ClassGeometryType;
  hotkey?: string | null;
  settings?: Record<string, unknown>;
  sortOrder?: number;
}

export interface TagMetaInput {
  name?: string;
  color?: string;
  valueType?: TagValueType;
  applicableTo?: TagApplicableTo;
  possibleValues?: string[] | null;
}

/** 썸네일을 그릴 샘플(주소 · 캐시 무효화에 쓰는 칸). */
export interface ThumbnailTarget {
  id: string;
  dataset_id: string;
  sample_type: string;
  updated_at: string;
}

/**
 * 선택 묶음(docs/guides/host-port.md "선택 묶음"). 묶음을 주면 그 기능을 그리고, 빼면 화면에서 감춘다. 묶음이
 * 없을 때 편집기의 훅은 빈 목록 · 아무 일도 하지 않는 변경을 돌려준다.
 */

/** 이슈 · 코멘트: 코멘트 도구(C) · 이슈 탭 · 캔버스의 이슈 표시 · "코멘트 보기" 설정. */
export interface Editor2DIssuesFeature {
  useSampleIssues(sampleId: string | undefined): HostQuery<Issue[]>;
  useIssueComments(issueId: string | undefined): HostQuery<IssueComment[]>;
  useCreateIssue(): HostMutation<
    {
      sampleId: string;
      posX: number;
      posY: number;
      body: string;
      frameIndex?: number | null;
      posZ?: number | null;
    },
    Issue | null
  >;
  useUpdateIssueStatus(): HostMutation<{issueId: string; status: IssueStatus}>;
  useDeleteIssue(): HostMutation<{issueId: string}>;
  useAddIssueComment(): HostMutation<{issueId: string; body: string}>;
  useDeleteIssueComment(): HostMutation<{issueCommentId: string}>;
}

/** 태그: 태그 탭 · 객체 속성의 태그 칸 · 동영상 타임라인의 태그 줄 · 태그 정의 대화상자. */
export interface Editor2DTagsFeature {
  useTagMetas(datasetId: string | undefined): HostQuery<TagMeta[]>;
  useCreateTagMeta(): HostMutation<TagMetaInput & {datasetId: string; name: string}>;
  useUpdateTagMeta(tagMetaId: string | undefined): HostMutation<TagMetaInput>;
  useSampleTags(sampleId: string | undefined): HostQuery<SampleTag[]>;
  useUpsertSampleTag(): HostMutation<{
    sampleId: string;
    tagMetaId: string;
    value?: string | null;
    frameIndex?: number | null;
    frameEnd?: number | null;
  }>;
  useRemoveSampleTag(): HostMutation<string>;
  useAnnotationTags(annotationId: string | undefined): HostQuery<AnnotationTag[]>;
  useUpsertAnnotationTag(): HostMutation<{
    annotationId: string;
    tagMetaId: string;
    value?: string | null;
  }>;
  useRemoveAnnotationTag(): HostMutation<string>;
}

/** 샘플 작업 상태: 머리줄의 상태 단추와, 처음 고칠 때 `in_progress` 로 바꾸는 동작. */
export interface Editor2DSampleStatusFeature {
  useUpdateSampleStatus(
    sampleId: string | undefined
  ): HostMutation<{status: SampleStatus}>;
}

export interface Editor2DHost {
  // 샘플 · 라벨
  useSample(sampleId: string | undefined): HostQuery<Sample>;
  useSiblingSamples(datasetId: string | undefined): HostQuery<Sample[]>;
  useAnnotations(sampleId: string | undefined): HostQuery<AnnotationRow[]>;
  useReplaceAnnotations(): HostMutation<
    {sampleId: string; items: ReplaceAnnotationsItem[]},
    AnnotationRow[]
  >;
  useWritable(datasetId: string | undefined): {
    writable: boolean;
    lockReason: DatasetLockReason | null;
  };
  useCurrentUserId(): string | null;

  // 클래스 · 키포인트 프리셋
  useClasses(datasetId: string | undefined): HostQuery<ClassRow[]>;
  useCreateClass(): HostMutation<
    ClassInput & {datasetId: string; name: string},
    ClassRow | null
  >;
  useUpdateClass(classId: string | undefined): HostMutation<ClassInput>;
  useClassGeometryUsage(
    datasetId: string | undefined,
    classId: string | undefined
  ): HostQuery<Partial<Record<string, number>>>;
  useKeypointPresets(projectId: string | undefined): HostQuery<KeypointPreset[]>;

  // 라벨 그림(샘플 목록의 오버레이)
  useUploadSampleOverlay(): HostMutation<{
    datasetId: string;
    sampleId: string;
    blob: Blob | null;
  }>;

  // 이미지 주소 · 명령형 읽기
  /** 샘플 썸네일의 blob 주소. 썸네일이 없는 종류이거나 받는 중이면 null 이다. */
  useSampleThumbnailUrl(
    sample: ThumbnailTarget | null | undefined,
    width: number
  ): string | null;
  /** 이전 샘플에서 복제 · 저장 충돌 뒤 다시 읽기. 실패는 던진다. */
  useFetchAnnotations(): (sampleId: string) => Promise<AnnotationRow[]>;
  /** 이웃 샘플(행 · 라벨 · 원본)을 미리 받아 둔다. */
  usePrefetchNeighbor(): (datasetId: string, sampleId: string) => void;
  /** 다른 곳에서 바뀐 라벨을 다시 읽게 한다. */
  useRefreshAnnotations(): (sampleId: string) => Promise<void>;
  getSampleContent(datasetId: string, sampleId: string): Promise<Blob>;

  // 오류
  saveErrorKind(error: unknown): SaveErrorKind;
  errorText(error: unknown): string;

  // 선택 묶음
  issues?: Editor2DIssuesFeature;
  tags?: Editor2DTagsFeature;
  sampleStatus?: Editor2DSampleStatusFeature;
}
