import type {PolygonGeometry} from '@/types/dataset';

import {signedRingArea} from '@/lib/geometry';

import type {Point2D, Ring} from '@/lib/geometry';

/**
 * Vertex cleanup for polygon annotations. Douglas-Peucker simplification lives
 * here together with the straightening pass built on top of it, because neither
 * is specific to masks: a polygon imported from COCO or produced by a detector
 * arrives with the same dense outline a traced mask does.
 *
 * Every function is pure and works in image pixel space — never screen pixels —
 * so a tolerance means the same thing at any zoom level and the editor can run
 * these synchronously on the current selection.
 */

/**
 * Which cleanup pass to run. `simplify` drops vertices that lie within the
 * tolerance of the line between their neighbours. `regularize` goes further: it
 * fits a line to each run of vertices and rebuilds the corners from where those
 * lines cross, which turns an approximated edge into an actually straight one.
 */
export type CleanupMode = 'simplify' | 'regularize';

/** Angle grid the straightening pass may snap edge directions onto. */
export type AngleSnap = 'off' | 'right' | 'octant';

export interface CleanupOptions {
  mode: CleanupMode;
  /** Douglas-Peucker tolerance, in image pixels. */
  tolerance: number;
  /** Straightening only: neighbouring edges closer than this fold into one. */
  minAngleDeg?: number;
  /** Straightening only. */
  angleSnap?: AngleSnap;
  /** Straightening only: how far an edge may be off the grid and still snap. */
  snapToleranceDeg?: number;
}

export interface CleanupStats {
  /** Vertex count summed over every ring, before and after the pass. */
  before: number;
  after: number;
  /**
   * True when at least one ring was left exactly as it was because cleaning it
   * would have destroyed it. A rougher outline beats a vanished object.
   */
  fellBack: boolean;
}

/** A line as a point on it plus a unit direction. */
export interface Line {
  m: Point2D;
  d: Point2D;
}

/** Edges this close together are the same edge split by a spurious corner. */
const DEFAULT_MIN_ANGLE_DEG = 8;
/** How far off the angle grid an edge may sit and still be snapped onto it. */
const DEFAULT_SNAP_TOLERANCE_DEG = 5;
/**
 * A rebuilt corner may not wander further than this from the corner
 * Douglas-Peucker found. Nearly parallel edges cross a long way from where they
 * visually meet, and a label that shoots off past the object is worse than one
 * that stays slightly rough.
 */
const CORNER_SHIFT_FACTOR = 4;
const CORNER_SHIFT_FLOOR = 2;

/**
 * Perpendicular distance from p to the infinite line ab (point distance when a
 * and b coincide).
 */
export function pointLineDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
}

/**
 * Douglas-Peucker on an open polyline, returning the indices it keeps. The walk
 * is iterative rather than recursive to stay safe on the very long boundaries a
 * big mask produces.
 */
function simplifyOpenIndices(points: Ring, epsilon: number): number[] {
  if (points.length <= 2) return points.map((_, i) => i);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop() as [number, number];
    let maxDist = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const d = pointLineDistance(points[i], points[first], points[last]);
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (index >= 0 && maxDist > epsilon) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i] === 1) out.push(i);
  }
  return out;
}

/** Douglas-Peucker on an open polyline. */
export function simplifyOpen(points: Ring, epsilon: number): Ring {
  return simplifyOpenIndices(points, epsilon).map(i => points[i]);
}

/**
 * Douglas-Peucker on a closed ring, reported as indices into the input plus
 * whether the tolerance dissolved the ring and the original had to be kept.
 *
 * A ring has no natural endpoints, and feeding it to the open version with
 * first === last degenerates every distance into "how far from the seam
 * vertex", which throws away real corners and can collapse the ring entirely.
 * Instead the ring is cut at two anchors — the seam and the vertex farthest
 * from it — and each half is simplified as an open chain.
 */
function simplifyRingDetailed(
  ring: Ring,
  epsilon: number
): {indices: number[]; collapsed: boolean} {
  const all = () => ring.map((_, i) => i);
  if (ring.length <= 3 || epsilon <= 0) return {indices: all(), collapsed: false};

  let far = 0;
  let farDist = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > farDist) {
      farDist = d;
      far = i;
    }
  }
  if (far === 0) return {indices: all(), collapsed: false};

  const first = simplifyOpenIndices(ring.slice(0, far + 1), epsilon);
  // The second chain runs from the far anchor back around to the seam, so its
  // local indices are offset by `far` and its final entry is the seam again.
  const second = simplifyOpenIndices([...ring.slice(far), ring[0]], epsilon);
  // Both halves carry the anchors; drop the duplicates at the joins.
  const merged = [...first.slice(0, -1), ...second.slice(0, -1).map(j => far + j)];
  return merged.length >= 3
    ? {indices: merged, collapsed: false}
    : {indices: all(), collapsed: true};
}

/**
 * Indices of the vertices Douglas-Peucker keeps on a closed ring. The
 * straightening pass needs these rather than the points themselves, so it can
 * recover the original run of vertices that lies between two surviving corners
 * and fit a line to it.
 */
export function simplifyRingIndices(ring: Ring, epsilon: number): number[] {
  return simplifyRingDetailed(ring, epsilon).indices;
}

/** Douglas-Peucker on a closed ring. */
export function simplifyRing(ring: Ring, epsilon: number): Ring {
  return simplifyRingDetailed(ring, epsilon).indices.map(i => ring[i]);
}

/** Twice the signed area of triangle oab. Sign encodes which way b turns. */
function orient(o: Point2D, a: Point2D, b: Point2D): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** True when p lies within the bounding box of segment ab (given collinearity). */
function withinSpan(a: Point2D, b: Point2D, p: Point2D): boolean {
  return (
    Math.min(a[0], b[0]) <= p[0] &&
    p[0] <= Math.max(a[0], b[0]) &&
    Math.min(a[1], b[1]) <= p[1] &&
    p[1] <= Math.max(a[1], b[1])
  );
}

/**
 * Do segments ab and cd share at least one point? Touching at an endpoint and
 * collinear overlap both count — a cleanup result that merely grazes itself is
 * still a polygon the editor cannot fill correctly.
 */
export function segmentsIntersect(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D
): boolean {
  const d1 = orient(c, d, a);
  const d2 = orient(c, d, b);
  const d3 = orient(a, b, c);
  const d4 = orient(a, b, d);
  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  if (d1 === 0 && withinSpan(c, d, a)) return true;
  if (d2 === 0 && withinSpan(c, d, b)) return true;
  if (d3 === 0 && withinSpan(a, b, c)) return true;
  if (d4 === 0 && withinSpan(a, b, d)) return true;
  return false;
}

/**
 * Does the ring avoid crossing itself? Adjacent edges are skipped because they
 * legitimately share a vertex. The scan is O(n²), which is fine: it runs on a
 * cleaned ring of a few dozen vertices, never on a raw traced boundary.
 */
export function isSimpleRing(ring: Ring): boolean {
  const n = ring.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Skip the shared-vertex pairs: j === i + 1, and the wrap-around pair
      // (i === 0, j === n - 1) whose edges meet at ring[0].
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsIntersect(a, b, ring[j], ring[(j + 1) % n])) return false;
    }
  }
  return true;
}

/** 2D cross product of two directions; for unit vectors this is sin of the
 *  angle between them. */
function crossD(a: Point2D, b: Point2D): number {
  return a[0] * b[1] - a[1] * b[0];
}

/**
 * Total-least-squares line through a run of points: the principal axis of their
 * covariance. Ordinary least squares would minimise vertical error only and
 * blow up on a vertical edge, which every axis-aligned label has two of.
 * Returns null when the points carry no direction at all (all identical).
 */
export function fitLine(points: Ring): Line | null {
  const n = points.length;
  if (n < 2) return null;

  let sx = 0;
  let sy = 0;
  for (const [x, y] of points) {
    sx += x;
    sy += y;
  }
  const mx = sx / n;
  const my = sy / n;

  let a = 0;
  let b = 0;
  let c = 0;
  for (const [x, y] of points) {
    const dx = x - mx;
    const dy = y - my;
    a += dx * dx;
    b += dx * dy;
    c += dy * dy;
  }
  if (a + c <= 1e-12) return null;

  // Larger eigenvalue of [[a, b], [b, c]], whose eigenvector is the long axis.
  const lambda = (a + c + Math.hypot(a - c, 2 * b)) / 2;
  let vx = b;
  let vy = lambda - a;
  if (Math.hypot(vx, vy) <= 1e-9) {
    vx = lambda - c;
    vy = b;
  }
  if (Math.hypot(vx, vy) <= 1e-9) {
    // Perfectly axis-aligned and b === 0: the matrix is already diagonal.
    vx = a >= c ? 1 : 0;
    vy = a >= c ? 0 : 1;
  }
  const len = Math.hypot(vx, vy);
  return {m: [mx, my], d: [vx / len, vy / len]};
}

/**
 * Where two lines cross, or null when they run within `minAngleDeg` of
 * parallel — at that point the crossing is numerically meaningless and lands
 * arbitrarily far away.
 */
export function lineIntersection(
  l1: Line,
  l2: Line,
  minAngleDeg: number
): Point2D | null {
  const denom = crossD(l1.d, l2.d);
  if (Math.abs(denom) < Math.sin((minAngleDeg * Math.PI) / 180)) return null;
  const rx = l2.m[0] - l1.m[0];
  const ry = l2.m[1] - l1.m[1];
  const t = (rx * l2.d[1] - ry * l2.d[0]) / denom;
  return [l1.m[0] + t * l1.d[0], l1.m[1] + t * l1.d[1]];
}

/**
 * Pull a direction onto the angle grid anchored at `theta0Deg`, but only if it
 * is already within `toleranceDeg` of a grid line. The grid is relative to the
 * shape's own dominant edge rather than to the image axes, so squaring up a
 * tilted object squares it against itself instead of rotating it upright.
 */
export function snapDirection(
  d: Point2D,
  theta0Deg: number,
  snap: AngleSnap,
  toleranceDeg: number
): Point2D {
  if (snap === 'off') return d;
  const period = snap === 'right' ? 90 : 45;
  const theta = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  const rel = theta - theta0Deg;
  const k = Math.round(rel / period);
  if (Math.abs(rel - k * period) > toleranceDeg) return d;
  const target = ((theta0Deg + k * period) * Math.PI) / 180;
  return [Math.cos(target), Math.sin(target)];
}

/** Straight-line distance between the first and last point of a run. */
function runSpan(run: Ring): number {
  const a = run[0];
  const b = run[run.length - 1];
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/**
 * Rebuild a ring out of straight edges. Douglas-Peucker picks the corners, each
 * run of original vertices between two corners gets a fitted line, and the
 * corners come back as the crossings of those lines — so an edge that was
 * approximated by a staircase becomes one actual straight segment.
 *
 * Every guard falls back to the plain simplified ring rather than to something
 * broken: a rougher outline beats a label that crosses itself or turns inside
 * out.
 */
function regularizeRingDetailed(
  ring: Ring,
  opts: CleanupOptions
): {ring: Ring; fellBack: boolean} {
  const minAngleDeg = opts.minAngleDeg ?? DEFAULT_MIN_ANGLE_DEG;
  const angleSnap = opts.angleSnap ?? 'off';
  const snapToleranceDeg = opts.snapToleranceDeg ?? DEFAULT_SNAP_TOLERANCE_DEG;

  const dp = simplifyRingDetailed(ring, opts.tolerance);
  const dpRing = dp.indices.map(i => ring[i]);
  if (dp.collapsed) return {ring: dpRing, fellBack: true};
  if (dp.indices.length < 3) return {ring: dpRing, fellBack: false};

  // Run s covers the original vertices from corner s through corner s + 1, so
  // consecutive runs overlap by exactly the corner they share.
  const n = ring.length;
  const corners = dp.indices;
  const runs: Ring[] = [];
  const anchors: Point2D[] = [];
  for (let s = 0; s < corners.length; s++) {
    const from = corners[s];
    const to = corners[(s + 1) % corners.length];
    const run: Ring = [];
    for (let i = from; ; i = (i + 1) % n) {
      run.push(ring[i]);
      if (i === to) break;
    }
    runs.push(run);
    anchors.push(ring[from]);
  }

  // Fold neighbours that turned out to be the same edge. Always take the
  // flattest pair first, so a chain of gentle bends collapses from the middle
  // out rather than in whatever order the ring happened to start.
  const sinMin = Math.sin((minAngleDeg * Math.PI) / 180);
  while (runs.length > 3) {
    const lines = runs.map(fitLine);
    let best = -1;
    let bestCross = sinMin;
    for (let s = 0; s < runs.length; s++) {
      const l1 = lines[s];
      const l2 = lines[(s + 1) % runs.length];
      if (!l1 || !l2) continue;
      const c = Math.abs(crossD(l1.d, l2.d));
      if (c < bestCross) {
        bestCross = c;
        best = s;
      }
    }
    if (best < 0) break;
    const next = (best + 1) % runs.length;
    runs[best] = [...runs[best], ...runs[next].slice(1)];
    if (next === 0) {
      // The merged run wraps the seam; dropping index 0 keeps the cycle intact.
      runs.shift();
      anchors.shift();
    } else {
      runs.splice(next, 1);
      anchors.splice(next, 1);
    }
  }

  const lines = runs.map(fitLine);
  const spans = runs.map(runSpan);

  if (angleSnap !== 'off') {
    let theta0 = 0;
    let bestSpan = -1;
    for (let s = 0; s < lines.length; s++) {
      const l = lines[s];
      if (!l || spans[s] <= bestSpan) continue;
      bestSpan = spans[s];
      theta0 = (Math.atan2(l.d[1], l.d[0]) * 180) / Math.PI;
    }
    for (let s = 0; s < lines.length; s++) {
      const l = lines[s];
      if (l)
        lines[s] = {m: l.m, d: snapDirection(l.d, theta0, angleSnap, snapToleranceDeg)};
    }
  }

  const maxShift = Math.max(opts.tolerance * CORNER_SHIFT_FACTOR, CORNER_SHIFT_FLOOR);
  // Snapping rotates an edge about its own centre, which moves its ends by a
  // distance the tolerance knows nothing about. Allow for that rotation, or the
  // guard would reject every corner the user explicitly asked to square up.
  const snapSlack =
    angleSnap === 'off' ? 0 : Math.sin((snapToleranceDeg * Math.PI) / 180);

  const out: Ring = [];
  const len = runs.length;
  for (let s = 0; s < len; s++) {
    const prev = (s - 1 + len) % len;
    const l1 = lines[prev];
    const l2 = lines[s];
    const anchor = anchors[s];
    const crossing = l1 && l2 ? lineIntersection(l1, l2, minAngleDeg) : null;
    const allowed = maxShift + snapSlack * Math.max(spans[prev], spans[s]);
    const shift = crossing
      ? Math.hypot(crossing[0] - anchor[0], crossing[1] - anchor[1])
      : Infinity;
    out.push(crossing && shift <= allowed ? crossing : anchor);
  }

  if (out.length < 3 || !isSimpleRing(out)) return {ring: dpRing, fellBack: true};
  const before = signedRingArea(dpRing);
  const after = signedRingArea(out);
  if (before !== 0 && (after === 0 || Math.sign(before) !== Math.sign(after))) {
    return {ring: dpRing, fellBack: true};
  }
  return {ring: out, fellBack: false};
}

/** Rebuild a ring out of straight edges. See `regularizeRingDetailed`. */
export function regularizeRing(ring: Ring, opts: CleanupOptions): Ring {
  return regularizeRingDetailed(ring, opts).ring;
}

/**
 * Clean up every ring of a polygon — the exterior and each hole — and report
 * how many vertices that saved. A ring the pass would have destroyed is handed
 * back untouched and flagged in `stats.fellBack`.
 */
export function cleanupPolygon(
  g: PolygonGeometry,
  opts: CleanupOptions
): {geometry: PolygonGeometry; stats: CleanupStats} {
  const rings: Ring[] = [g.exterior, ...(g.interiors ?? [])];
  let before = 0;
  let after = 0;
  let fellBack = false;

  const cleaned = rings.map(ring => {
    before += ring.length;
    let next: Ring;
    if (opts.mode === 'regularize') {
      const result = regularizeRingDetailed(ring, opts);
      if (result.fellBack) fellBack = true;
      next = result.ring;
    } else {
      const {indices, collapsed} = simplifyRingDetailed(ring, opts.tolerance);
      if (collapsed) fellBack = true;
      next = indices.map(i => ring[i]);
    }
    after += next.length;
    return next;
  });

  const [exterior, ...interiors] = cleaned;
  return {
    geometry: interiors.length ? {exterior, interiors} : {exterior},
    stats: {before, after, fellBack},
  };
}
