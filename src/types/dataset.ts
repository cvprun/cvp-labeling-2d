/**
 * 2D 편집기의 도메인 타입(어노테이션 · 샘플 · 클래스 · 태그). 앱의 `types/dataset.ts` 를 가져오지 않는다.
 * host 가 주는 행이 이 꼴을 만족하는지는 앱의 route 파일(host 묶음)에서 tsc 가 본다
 * (docs/guides/editor-boundary.md).
 */

export type SampleStatus = 'unlabeled' | 'in_progress' | 'labeled' | 'reviewed';

/**
 * 2D 편집기가 그리고 고치는 지오메트리. 서버의 행에는 이 밖의 값도 올 수 있다. 그런 행은 편집하지 않고
 * 저장할 때 받은 그대로 돌려보낸다.
 */
export type GeometryType =
  | 'rectangle'
  | 'rotated_rectangle'
  | 'polygon'
  | 'polyline'
  | 'point'
  | 'keypoints'
  | 'ellipse'
  | 'bitmap'
  | 'classification';

/** 클래스가 고르는 지오메트리. `any` 클래스는 어느 도구로도 그린다. */
export type ClassGeometryType = GeometryType | 'any';

export type TagValueType = 'none' | 'string' | 'number' | 'oneof';

export type TagApplicableTo = 'sample' | 'annotation' | 'both';

export interface Sample {
  id: string;
  dataset_id: string;
  name: string;
  sample_type: string;
  storage_key: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  frame_count: number | null;
  metadata: Record<string, unknown>;
  status: SampleStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** host 가 주는 클래스 행. 지오메트리는 편집기가 좁힌다({@link ClassDef}). */
export interface ClassRow {
  id: string;
  dataset_id: string;
  name: string;
  color: string;
  geometry_type: string;
  hotkey: string | null;
  settings: Record<string, unknown>;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** 2D 편집기가 쓰는 클래스. 지오메트리가 {@link ClassGeometryType} 인 행이다. */
export interface ClassDef extends Omit<ClassRow, 'geometry_type'> {
  geometry_type: ClassGeometryType;
}

/** A single joint in a keypoint skeleton preset (schematic editor position). */
export interface KeypointPresetNode {
  /** Joint label (e.g. "left_eye"). */
  name: string;
  /** Schematic x position in the editor canvas. */
  x: number;
  /** Schematic y position in the editor canvas. */
  y: number;
}

/**
 * Project-scoped, reusable keypoint skeleton template. Defined graphically and
 * applied to keypoint classes (copied into settings.skeleton).
 * Schema owner: postgres/510-datasets/450-keypoint_presets/
 */
export interface KeypointPreset {
  id: string;
  project_id: string;
  name: string;
  /** URL 슬러그. NULL 이면 UUID 로만 접근한다. 링크는 `slug ?? id`. */
  slug: string | null;
  description: string | null;
  /** 2 = applies to `keypoints` classes. 2D 편집기는 2 인 프리셋만 고른다. */
  dimensions: 2 | 3;
  nodes: KeypointPresetNode[];
  /** Bones as [from, to] node-index pairs. */
  edges: Array<[number, number]>;
  color: string;
  /** Joint diameter (schematic px) applied when placing the skeleton. */
  point_size: number;
  /** Bone stroke width (schematic px) applied when placing the skeleton. */
  line_width: number;
  created_at: string;
  updated_at: string;
}

export interface TagMeta {
  id: string;
  dataset_id: string;
  name: string;
  color: string;
  value_type: TagValueType;
  applicable_to: TagApplicableTo;
  possible_values: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface RectangleGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface PolygonGeometry {
  exterior: Array<[number, number]>;
  interiors?: Array<Array<[number, number]>>;
}

export interface PolylineGeometry {
  points: Array<[number, number]>;
}

export interface PointGeometry {
  x: number;
  y: number;
}

/**
 * COCO-style keypoint visibility. 0 = absent (not in the image; coordinates are
 * parked and the joint renders as a faint ghost), 1 = occluded (present but
 * hidden; positioned, rendered dimmed), 2 = visible.
 */
export type KeypointVisibility = 0 | 1 | 2;

export interface KeypointNode {
  /** Optional label matching the class skeleton template (e.g. "left_eye"). */
  name?: string;
  x: number;
  y: number;
  /**
   * COCO visibility: 0 absent, 1 occluded, 2 visible. Always read via
   * `nodeVisibility()`, which also normalizes pre-migration JSONB that still
   * carries the old binary `visible` flag (true→2, false→1).
   */
  visibility: KeypointVisibility;
}

export interface KeypointsGeometry {
  nodes: KeypointNode[];
  /** Pairs of node indices to connect with skeleton edges. */
  edges?: Array<[number, number]>;
  /**
   * Joint circle diameter in image px, baked in from the class skeleton preset
   * at placement time. Absent = free-placed / legacy; renderer uses its default.
   */
  pointSize?: number;
  /** Skeleton bone stroke width in image px (from the preset). */
  lineWidth?: number;
}

export interface BitmapGeometry {
  origin: [number, number];
  data: string;
  width: number;
  height: number;
}

/** 2D 타원/원. cx/cy 중심, rx/ry 반축, rotation(라디안) 선택. */
export interface EllipseGeometry {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotation?: number;
}

export type AnnotationGeometry =
  | RectangleGeometry
  | PolygonGeometry
  | PolylineGeometry
  | PointGeometry
  | KeypointsGeometry
  | BitmapGeometry
  | EllipseGeometry
  | Record<string, never>;

/**
 * host 가 주는 어노테이션 행. `geometry_type` 이 {@link GeometryType} 이 아닌 행은 편집하지 않고 저장할
 * 때 받은 그대로 돌려보낸다.
 */
export interface AnnotationRow {
  id: string;
  sample_id: string;
  class_id: string;
  geometry_type: string;
  geometry: unknown;
  frame_index: number | null;
  track_id: string | null;
  is_locked: boolean;
  is_hidden: boolean;
  /** 샘플 내 표시/그리기 순서. 오름차순 = 뒤 → 앞 (큰 값이 위에 그려짐). */
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** 2D 편집기가 고치는 어노테이션 행. */
export interface Annotation extends Omit<AnnotationRow, 'geometry_type' | 'geometry'> {
  geometry_type: GeometryType;
  geometry: AnnotationGeometry;
}

export interface SampleTag {
  id: string;
  sample_id: string;
  tag_meta_id: string;
  value: string | null;
  frame_index: number | null;
  frame_end: number | null;
}

export interface AnnotationTag {
  id: string;
  annotation_id: string;
  tag_meta_id: string;
  value: string | null;
}

/** 라벨링 리뷰 이슈의 처리 상태. */
export type IssueStatus = 'open' | 'resolved';

/**
 * sample의 한 지점에 핀으로 고정되는 리뷰 이슈(코멘트 스레드). 어노테이션에
 * 대한 의견·지적을 남기는 용도. list_sample_issues / create_issue /
 * update_issue_status RPC가 투영하는 형태 (작성자 email + 코멘트 개수 포함).
 */
export interface Issue {
  id: string;
  sample_id: string;
  author_id: string;
  author_email: string | null;
  pos_x: number;
  pos_y: number;
  frame_index: number | null;
  status: IssueStatus;
  resolved_by: string | null;
  resolved_at: string | null;
  comment_count: number;
  created_at: string;
  updated_at: string;
}

/** 이슈에 달린 개별 코멘트(대화). list_issue_comments / add_issue_comment 투영. */
export interface IssueComment {
  id: string;
  issue_id: string;
  author_id: string;
  author_email: string | null;
  body: string;
  created_at: string;
  updated_at: string;
}
