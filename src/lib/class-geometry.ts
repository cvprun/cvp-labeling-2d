import type {ClassGeometryType} from '@/types/dataset';

/** 키포인트는 스켈레톤(settings)과 짝이라 도형만 따로 바꿀 수 없다. */
const KEYPOINT_GEOMETRY: ClassGeometryType = 'keypoints';

/**
 * 이미 있는 클래스가 옮겨 갈 수 있는 geometry 목록. 서버 `update_class` 의 규칙과
 * 같다:
 * - `any` 로 넓히는 것은 늘 된다
 * - 특정 도형으로 좁히려면 이 클래스의 어노테이션이 모두 그 도형이어야 한다
 * - 키포인트 클래스는 바꾸지 않고, 다른 클래스를 키포인트로 바꾸지도 않는다
 *
 * 쓰임새(`usage`, 도형별 어노테이션 수)를 아직 모르면 현재 값만 돌려준다. 모르는
 * 채로 열어 두면 서버가 거절할 선택지를 보여 주게 된다.
 */
export function editableGeometries(
  current: ClassGeometryType,
  usage: Partial<Record<string, number>> | null | undefined,
  allowed: readonly ClassGeometryType[]
): ClassGeometryType[] {
  if (!usage || current === KEYPOINT_GEOMETRY) {
    return [current];
  }
  const used = Object.keys(usage).filter(geometry => (usage[geometry] ?? 0) > 0);
  const options = allowed.filter(
    geometry =>
      geometry === current ||
      (geometry !== KEYPOINT_GEOMETRY &&
        (geometry === 'any' || used.every(kind => kind === geometry)))
  );
  return options.includes(current) ? options : [current, ...options];
}
