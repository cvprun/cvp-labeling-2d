/**
 * 저장할 라벨 하나. 앱의 `lib/annotations` 의 `ReplaceAnnotationsItem` 과 같은 꼴이다. 편집기가 다루지 않는
 * 행도 받은 그대로 실어 보내므로 지오메트리를 좁히지 않는다.
 */
export interface ReplaceAnnotationsItem {
  classId: string;
  geometryType: string;
  geometry: unknown;
  frameIndex?: number | null;
  isLocked?: boolean;
  isHidden?: boolean;
  trackId?: string | null;
}

/** 데이터셋이 잠긴 까닭. 잠기면 편집기는 읽기 전용이다. */
export type DatasetLockReason = 'manual' | 'importing';
