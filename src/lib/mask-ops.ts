import type {BitmapGeometry, PolygonGeometry} from '@/types/dataset';

import {bitmapToTightGeometry, createBitmap, decodeRLE} from '@/lib/bitmap';
import {pointInRing, signedRingArea} from '@/lib/geometry';
import {simplifyRing} from '@/lib/polygon-cleanup';

import type {Ring} from '@/lib/geometry';

/**
 * Geometry conversions between masks (BitmapGeometry) and polygons, plus mask
 * union. Every function is pure and works in image pixel space, so the editor
 * can run them synchronously on the current selection and feed the result
 * straight back into addAnnotation/updateAnnotation.
 */

/** Refuse to rasterize a polygon larger than this many pixels. A stray
 *  coordinate would otherwise try to allocate gigabytes. */
const MAX_RASTER_PIXELS = 64_000_000;

/**
 * Default Douglas-Peucker tolerance, in pixels. Measured rather than reasoned
 * from first principles: a boundary is traced along pixel *edges* rather than
 * pixel centres, and the simplifier measures deviation against the chord
 * between two staircase corners rather than against a best-fit line, so the
 * half pixel a pixel-centre argument suggests is far too small to erase
 * anything. Contouring a 160x60 rectangle at several angles (ideal: 4
 * vertices) gives:
 *
 *       eps   0.5  0.75     1  1.25   1.5
 *     5 deg    80     4     4     4     4
 *    20 deg   230    89    56     7     7
 *    45 deg   616     4     4     4     4
 *    70 deg   232    84    64     8     8
 *
 * 1.25 is where every angle lands within a couple of vertices of the ideal;
 * below it a shallow edge keeps most of its staircase, and at half a pixel a
 * diagonal keeps essentially all of it. The ceiling is set by thin structures:
 * at 2 a 2px-wide bar stops simplifying, because its ring would collapse below
 * a triangle and the traced outline is kept whole instead. A 1px bar already
 * does that at this tolerance — intact, but unsimplified. That is the intended
 * failure: a rougher outline beats a vanished object, and vertex cleanup can
 * always be run by hand afterwards.
 */
const DEFAULT_SIMPLIFY_EPSILON = 1.25;

/**
 * A mask's origin is a plain number and a dragged mask can end up on a
 * fractional offset, but compositing masks together only makes sense on a
 * shared pixel grid. Snapping costs at most half a pixel of placement.
 */
function snappedOrigin(g: BitmapGeometry): [number, number] {
  return [Math.round(g.origin[0]), Math.round(g.origin[1])];
}

/**
 * Union of two or more masks into a single mask. The inputs keep their own
 * crops, so they are composited onto a canvas spanning all of them and the
 * result is re-cropped to its own tight bounds. Returns null if the union is
 * empty.
 */
export function mergeBitmapGeometries(geoms: BitmapGeometry[]): BitmapGeometry | null {
  if (geoms.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const g of geoms) {
    const [ox, oy] = snappedOrigin(g);
    minX = Math.min(minX, ox);
    minY = Math.min(minY, oy);
    maxX = Math.max(maxX, ox + g.width);
    maxY = Math.max(maxY, oy + g.height);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  if (w * h > MAX_RASTER_PIXELS) return null;

  const canvas = createBitmap(w, h);
  for (const g of geoms) {
    const src = decodeRLE(g.data, g.width, g.height);
    const [ox, oy] = snappedOrigin(g);
    const dx = ox - minX;
    const dy = oy - minY;
    for (let y = 0; y < g.height; y++) {
      for (let x = 0; x < g.width; x++) {
        if (src.data[y * g.width + x]) canvas.data[(y + dy) * w + (x + dx)] = 1;
      }
    }
  }

  const tight = bitmapToTightGeometry(canvas);
  if (!tight) return null;
  return {...tight, origin: [tight.origin[0] + minX, tight.origin[1] + minY]};
}

/**
 * Trace every closed boundary of a mask by walking the lattice edges between a
 * filled pixel and an empty neighbour. Each filled pixel contributes the sides
 * that face empty space, oriented so the filled area is consistently on one
 * side; chaining those directed edges yields one loop per boundary. With y
 * pointing down, an outer boundary comes out with a positive signed area and a
 * hole with a negative one, which is what separates the two afterwards.
 */
function traceBoundaryRings(
  data: Uint8Array,
  w: number,
  h: number
): Array<{ring: Ring; area: number}> {
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : data[y * w + x];

  // Lattice points are (w+1) x (h+1); pack them into a single integer key.
  const stride = w + 1;
  const key = (x: number, y: number) => y * stride + x;
  const edges = new Map<number, number[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k = key(x1, y1);
    const arr = edges.get(k);
    if (arr) arr.push(key(x2, y2));
    else edges.set(k, [key(x2, y2)]);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y); // top, rightwards
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1); // right, downwards
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1); // bottom, leftwards
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y); // left, upwards
    }
  }

  // Every boundary vertex has as many outgoing edges as incoming ones, so a
  // walk that consumes edges as it goes always closes back on its start.
  const rings: Array<{ring: Ring; area: number}> = [];
  const starts = Array.from(edges.keys());
  for (const start of starts) {
    while (edges.get(start)?.length) {
      const path: number[] = [];
      let cur = start;
      for (;;) {
        const outs = edges.get(cur);
        if (!outs || outs.length === 0) break;
        const next = outs.pop() as number;
        if (outs.length === 0) edges.delete(cur);
        path.push(cur);
        cur = next;
        if (cur === start) break;
      }
      if (path.length < 4) continue;
      const ring: Ring = path.map(k => [k % stride, Math.floor(k / stride)]);
      rings.push({ring, area: signedRingArea(ring)});
    }
  }
  return rings;
}

/**
 * Contour a mask into polygons. A mask with disconnected blobs yields one
 * polygon per blob (a PolygonGeometry has a single exterior), and each blob's
 * enclosed holes become that polygon's interior rings. Boundaries are traced on
 * the pixel lattice and then simplified, so the result follows the mask edge
 * without carrying its single-pixel staircase. Returns an empty array for an
 * empty mask.
 */
export function bitmapGeometryToPolygons(
  g: BitmapGeometry,
  epsilon: number = DEFAULT_SIMPLIFY_EPSILON
): PolygonGeometry[] {
  const bm = decodeRLE(g.data, g.width, g.height);
  const [ox, oy] = snappedOrigin(g);
  const traced = traceBoundaryRings(bm.data, g.width, g.height);

  const outers: Array<{ring: Ring; area: number}> = [];
  const holes: Array<{ring: Ring; area: number}> = [];
  for (const r of traced) {
    const simplified = simplifyRing(r.ring, epsilon).map(
      ([x, y]) => [x + ox, y + oy] as [number, number]
    );
    if (simplified.length < 3) continue;
    (r.area > 0 ? outers : holes).push({ring: simplified, area: r.area});
  }
  if (outers.length === 0) return [];

  // Smallest containing outer wins, so a hole inside a blob that itself sits in
  // a larger hole attaches to the blob rather than to the outer shell.
  const byArea = [...outers].sort((a, b) => Math.abs(a.area) - Math.abs(b.area));
  const interiors = new Map<Ring, Ring[]>();
  for (const hole of holes) {
    const owner = byArea.find(o =>
      pointInRing(o.ring, hole.ring[0][0], hole.ring[0][1])
    );
    if (!owner) continue;
    const list = interiors.get(owner.ring);
    if (list) list.push(hole.ring);
    else interiors.set(owner.ring, [hole.ring]);
  }

  return outers.map(o => {
    const rings = interiors.get(o.ring);
    return rings?.length ? {exterior: o.ring, interiors: rings} : {exterior: o.ring};
  });
}

/**
 * Rasterize a polygon into a mask. Interior rings are cut out: an even-odd
 * scanline fill treats them as holes automatically, without needing the rings
 * to wind in any particular direction. A pixel is filled when its centre falls
 * inside. `bounds` (the image size) clips the result so a polygon dragged past
 * the edge doesn't allocate off-image rows. Returns null when nothing is
 * covered.
 */
export function polygonToBitmapGeometry(
  g: PolygonGeometry,
  bounds?: {width: number; height: number}
): BitmapGeometry | null {
  const rings = [g.exterior, ...(g.interiors ?? [])].filter(r => r.length >= 3);
  if (rings.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rings) {
    for (const [x, y] of r) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  const x0 = Math.max(0, Math.floor(minX));
  const y0 = Math.max(0, Math.floor(minY));
  const x1 = bounds ? Math.min(bounds.width, Math.ceil(maxX)) : Math.ceil(maxX);
  const y1 = bounds ? Math.min(bounds.height, Math.ceil(maxY)) : Math.ceil(maxY);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0 || w * h > MAX_RASTER_PIXELS) return null;

  const bm = createBitmap(w, h);
  const xs: number[] = [];
  for (let py = 0; py < h; py++) {
    const sy = y0 + py + 0.5;
    xs.length = 0;
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) {
        const [ax, ay] = r[i];
        const [bx, by] = r[(i + 1) % r.length];
        // Half-open comparison: a scanline through a shared vertex crosses the
        // outline once, not twice.
        if (ay > sy === by > sy) continue;
        xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const from = Math.max(x0, Math.ceil(xs[i] - 0.5));
      const to = Math.min(x1 - 1, Math.floor(xs[i + 1] - 0.5));
      for (let x = from; x <= to; x++) bm.data[py * w + (x - x0)] = 1;
    }
  }

  const tight = bitmapToTightGeometry(bm);
  if (!tight) return null;
  return {...tight, origin: [tight.origin[0] + x0, tight.origin[1] + y0]};
}
