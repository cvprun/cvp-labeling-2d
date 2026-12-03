import {
  Ban,
  Brush,
  CheckCheck,
  Circle,
  CircleDot,
  CircleQuestionMark,
  Diamond,
  Hash,
  Image,
  Layers,
  LineSquiggle,
  List,
  Pentagon,
  PersonStanding,
  Shapes,
  Spline,
  Square,
  Tags,
  Type,
  type LucideIcon,
} from 'lucide-react';

import type {
  ClassGeometryType,
  SampleStatus,
  TagApplicableTo,
  TagValueType,
} from '@/types/dataset';

/** Icon shown for each annotation geometry type (class tables, overview). */
export const GEOMETRY_ICONS: Record<ClassGeometryType, LucideIcon> = {
  rectangle: Square,
  rotated_rectangle: Diamond,
  polygon: Pentagon,
  polyline: Spline,
  point: CircleDot,
  keypoints: PersonStanding,
  ellipse: Circle,
  bitmap: Brush,
  classification: Tags,
  any: Shapes,
};

/** i18n key for each geometry type label (mirrors `classManager.geometry_*`). */
export const GEOMETRY_I18N_KEYS = {
  rectangle: 'classManager.geometry_rectangle',
  rotated_rectangle: 'classManager.geometry_rotated_rectangle',
  polygon: 'classManager.geometry_polygon',
  polyline: 'classManager.geometry_polyline',
  point: 'classManager.geometry_point',
  keypoints: 'classManager.geometry_keypoints',
  ellipse: 'classManager.geometry_ellipse',
  bitmap: 'classManager.geometry_bitmap',
  classification: 'classManager.geometry_classification',
  any: 'classManager.geometry_any',
} as const satisfies Record<ClassGeometryType, string>;

/** Icon shown for each tag value type. */
export const TAG_VALUE_TYPE_ICONS: Record<TagValueType, LucideIcon> = {
  none: Ban,
  string: Type,
  number: Hash,
  oneof: List,
};

/** Icon shown for each tag applicable-to scope. */
export const TAG_APPLICABLE_TO_ICONS: Record<TagApplicableTo, LucideIcon> = {
  sample: Image,
  annotation: Shapes,
  both: Layers,
};

/** Icon shown for each sample labeling status. */
export const SAMPLE_STATUS_ICONS: Record<SampleStatus, LucideIcon> = {
  unlabeled: CircleQuestionMark,
  in_progress: LineSquiggle,
  labeled: Tags,
  reviewed: CheckCheck,
};

/**
 * 샘플 상태 표기 색 — 회색(미라벨링) → 앰버(진행 중) → 초록(라벨링 완료) →
 * 스카이(검토 완료). 작업이 앞으로 갈수록 색이 바뀌므로 아이콘을 읽기 전에
 * 색만으로도 어디까지 왔는지 구분된다.
 *
 * 두 표는 같은 색의 두 가지 쓰임새다 — 배지(면), 아이콘·글자(선).
 * 배지는 넷 다 같은 꼴(연한 틴트 + 같은 계열의 진한 글씨)이라 한 상태만 꽉 찬
 * 면으로 튀지 않는다.
 */
export const SAMPLE_STATUS_BADGE_CLASSES: Record<SampleStatus, string> = {
  unlabeled:
    'border-zinc-300 bg-transparent text-zinc-600 dark:border-zinc-600 dark:text-zinc-400',
  in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  labeled: 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400',
  reviewed: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400',
};

/** 아이콘·글자만 물들일 때(표 머리칸, 드롭다운, 목록 항목). */
export const SAMPLE_STATUS_TEXT_CLASSES: Record<SampleStatus, string> = {
  unlabeled: 'text-muted-foreground',
  in_progress: 'text-amber-600 dark:text-amber-400',
  labeled: 'text-green-600 dark:text-green-400',
  reviewed: 'text-sky-600 dark:text-sky-400',
};
