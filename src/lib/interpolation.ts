import type {
  AnnotationGeometry,
  GeometryType,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
} from '@/types/dataset';

export interface Keyframe<G = AnnotationGeometry> {
  frame: number;
  geometry: G;
}

/** Back-compat alias — the rectangle interpolator predates the generic type. */
export type RectangleKeyframe = Keyframe<RectangleGeometry>;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

type Located<G> =
  {kind: 'exact'; geometry: G} | {kind: 'between'; prev: G; next: G; t: number};

/**
 * Find where `frame` sits among a track's keyframes: exactly on one, or between
 * two (with the blend factor `t`). Returns null when `frame` lies outside the
 * keyframe range or the track has a single keyframe that does not match.
 *
 * Precondition: `keyframes` is non-empty. Keyframes need not be sorted.
 */
function locate<G>(frame: number, keyframes: Array<Keyframe<G>>): Located<G> | null {
  if (keyframes.length === 0) return null;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);

  if (sorted.length === 1) {
    return sorted[0].frame === frame
      ? {kind: 'exact', geometry: sorted[0].geometry}
      : null;
  }
  if (frame < sorted[0].frame || frame > sorted[sorted.length - 1].frame) {
    return null;
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const prev = sorted[i];
    const next = sorted[i + 1];
    if (frame === prev.frame) return {kind: 'exact', geometry: prev.geometry};
    if (frame === next.frame) return {kind: 'exact', geometry: next.geometry};
    if (frame > prev.frame && frame < next.frame) {
      const span = next.frame - prev.frame;
      const t = span > 0 ? (frame - prev.frame) / span : 0;
      return {kind: 'between', prev: prev.geometry, next: next.geometry, t};
    }
  }
  return null;
}

/**
 * Linear interpolation of rectangle geometry between two keyframes by frame
 * index. Returns null when `frame` lies outside the keyframes range or the
 * track has fewer than two keyframes.
 */
export function interpolateRectangle(
  frame: number,
  keyframes: Array<Keyframe<RectangleGeometry>>
): RectangleGeometry | null {
  const at = locate(frame, keyframes);
  if (!at) return null;
  if (at.kind === 'exact') return at.geometry;
  const {prev, next, t} = at;
  return {
    x: lerp(prev.x, next.x, t),
    y: lerp(prev.y, next.y, t),
    width: lerp(prev.width, next.width, t),
    height: lerp(prev.height, next.height, t),
    rotation: lerp(prev.rotation ?? 0, next.rotation ?? 0, t),
  };
}

/** Linear interpolation of a single point. */
export function interpolatePoint(
  frame: number,
  keyframes: Array<Keyframe<PointGeometry>>
): PointGeometry | null {
  const at = locate(frame, keyframes);
  if (!at) return null;
  if (at.kind === 'exact') return at.geometry;
  const {prev, next, t} = at;
  return {x: lerp(prev.x, next.x, t), y: lerp(prev.y, next.y, t)};
}

/**
 * Interpolate a polyline vertex-by-vertex. Falls back (null) when the two
 * bounding keyframes have different vertex counts — there is no correspondence
 * to blend, so the caller holds the previous keyframe instead.
 */
export function interpolatePolyline(
  frame: number,
  keyframes: Array<Keyframe<PolylineGeometry>>
): PolylineGeometry | null {
  const at = locate(frame, keyframes);
  if (!at) return null;
  if (at.kind === 'exact') return at.geometry;
  const {prev, next, t} = at;
  if (prev.points.length !== next.points.length) return null;
  return {
    points: prev.points.map(
      ([x, y], i) =>
        [lerp(x, next.points[i][0], t), lerp(y, next.points[i][1], t)] as [
          number,
          number,
        ]
    ),
  };
}

function ringsMatch(
  a: Array<Array<[number, number]>>,
  b: Array<Array<[number, number]>>
) {
  return a.length === b.length && a.every((ring, i) => ring.length === b[i].length);
}

/**
 * Interpolate a polygon vertex-by-vertex (exterior and interior rings). Falls
 * back (null) when the exterior or interior ring structure differs between the
 * two bounding keyframes, so the caller holds the previous keyframe.
 */
export function interpolatePolygon(
  frame: number,
  keyframes: Array<Keyframe<PolygonGeometry>>
): PolygonGeometry | null {
  const at = locate(frame, keyframes);
  if (!at) return null;
  if (at.kind === 'exact') return at.geometry;
  const {prev, next, t} = at;
  if (prev.exterior.length !== next.exterior.length) return null;
  const prevInteriors = prev.interiors ?? [];
  const nextInteriors = next.interiors ?? [];
  if (!ringsMatch(prevInteriors, nextInteriors)) return null;
  const blendRing = (ring: Array<[number, number]>, other: Array<[number, number]>) =>
    ring.map(
      ([x, y], i) =>
        [lerp(x, other[i][0], t), lerp(y, other[i][1], t)] as [number, number]
    );
  const result: PolygonGeometry = {
    exterior: blendRing(prev.exterior, next.exterior),
  };
  if (prevInteriors.length > 0) {
    result.interiors = prevInteriors.map((ring, i) =>
      blendRing(ring, nextInteriors[i])
    );
  }
  return result;
}

/**
 * Interpolate keypoint node positions. Visibility, names, edges, and sizing are
 * held from the previous keyframe (only coordinates blend). Falls back (null)
 * when the node counts differ.
 */
export function interpolateKeypoints(
  frame: number,
  keyframes: Array<Keyframe<KeypointsGeometry>>
): KeypointsGeometry | null {
  const at = locate(frame, keyframes);
  if (!at) return null;
  if (at.kind === 'exact') return at.geometry;
  const {prev, next, t} = at;
  if (prev.nodes.length !== next.nodes.length) return null;
  return {
    ...prev,
    nodes: prev.nodes.map((node, i) => ({
      ...node,
      x: lerp(node.x, next.nodes[i].x, t),
      y: lerp(node.y, next.nodes[i].y, t),
    })),
  };
}

/**
 * Dispatch to the right interpolator for a geometry type. Returns null for
 * non-interpolatable types (bitmap, ellipse, classification) or when the bounding
 * keyframes are structurally incompatible — callers hold the previous keyframe
 * in that case.
 */
export function interpolateGeometry(
  type: GeometryType,
  frame: number,
  keyframes: Array<Keyframe>
): AnnotationGeometry | null {
  switch (type) {
    case 'rectangle':
    case 'rotated_rectangle':
      return interpolateRectangle(
        frame,
        keyframes as Array<Keyframe<RectangleGeometry>>
      );
    case 'point':
      return interpolatePoint(frame, keyframes as Array<Keyframe<PointGeometry>>);
    case 'polyline':
      return interpolatePolyline(frame, keyframes as Array<Keyframe<PolylineGeometry>>);
    case 'polygon':
      return interpolatePolygon(frame, keyframes as Array<Keyframe<PolygonGeometry>>);
    case 'keypoints':
      return interpolateKeypoints(
        frame,
        keyframes as Array<Keyframe<KeypointsGeometry>>
      );
    default:
      return null;
  }
}
