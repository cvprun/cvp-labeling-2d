/** 2D 편집기의 공개 진입점(docs/guides/host-port.md). */
export {default as Editor2D, type Editor2DProps} from '@/Editor2D';
export {default as EditorHostProvider} from '@/host/HostProvider';
export {editor2dI18n} from '@/i18n/resources';
export type {
  ClassInput,
  Editor2DHost,
  Editor2DIssuesFeature,
  Editor2DSampleStatusFeature,
  Editor2DTagsFeature,
  HostMutateOptions,
  HostMutation,
  HostQuery,
  SaveErrorKind,
  TagMetaInput,
  ThumbnailTarget,
} from '@/host/host';
export type {Editor2DHostFeatures} from '@/host/hooks';
// host 가 주고받는 행과 입력.
export type {DatasetLockReason, ReplaceAnnotationsItem} from '@/types/annotation';
export type {
  AnnotationGeometry,
  AnnotationRow,
  AnnotationTag,
  BitmapGeometry,
  ClassGeometryType,
  ClassRow,
  EllipseGeometry,
  GeometryType,
  Issue,
  IssueComment,
  IssueStatus,
  KeypointNode,
  KeypointPreset,
  KeypointPresetNode,
  KeypointsGeometry,
  KeypointVisibility,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
  Sample,
  SampleStatus,
  SampleTag,
  TagApplicableTo,
  TagMeta,
  TagValueType,
} from '@/types/dataset';
