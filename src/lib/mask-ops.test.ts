import {describe, expect, it} from 'vitest';

import type {BitmapGeometry, PolygonGeometry} from '@/types/dataset';

import {bitmapToTightGeometry, createBitmap, decodeRLE} from '@/lib/bitmap';
import {
  bitmapGeometryToPolygons,
  mergeBitmapGeometries,
  polygonToBitmapGeometry,
} from '@/lib/mask-ops';

/** Build a mask geometry from an ASCII art block ('#' = filled). */
function maskFrom(rows: string[], origin: [number, number] = [0, 0]): BitmapGeometry {
  const h = rows.length;
  const w = rows[0].length;
  const bm = createBitmap(w, h);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '#') bm.data[y * w + x] = 1;
    });
  });
  const tight = bitmapToTightGeometry(bm);
  if (!tight) throw new Error('empty mask');
  return {...tight, origin: [tight.origin[0] + origin[0], tight.origin[1] + origin[1]]};
}

/** Render a mask geometry back to ASCII art over a fixed frame. */
function render(g: BitmapGeometry, w: number, h: number): string[] {
  const bm = decodeRLE(g.data, g.width, g.height);
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      const lx = x - g.origin[0];
      const ly = y - g.origin[1];
      const on =
        lx >= 0 &&
        ly >= 0 &&
        lx < g.width &&
        ly < g.height &&
        bm.data[ly * g.width + lx];
      row += on ? '#' : '.';
    }
    out.push(row);
  }
  return out;
}

describe('mergeBitmapGeometries', () => {
  it('unions overlapping masks and re-crops to tight bounds', () => {
    const a = maskFrom(['##.', '##.', '...']);
    const b = maskFrom(['...', '.##', '.##']);
    const merged = mergeBitmapGeometries([a, b]);
    expect(merged).not.toBeNull();
    expect(render(merged as BitmapGeometry, 3, 3)).toEqual(['##.', '###', '.##']);
  });

  it('spans disjoint masks that sit far apart', () => {
    const a = maskFrom(['#']);
    const b = maskFrom(['#'], [3, 2]);
    const merged = mergeBitmapGeometries([a, b]) as BitmapGeometry;
    expect(merged.origin).toEqual([0, 0]);
    expect(merged.width).toBe(4);
    expect(merged.height).toBe(3);
    expect(render(merged, 4, 3)).toEqual(['#...', '....', '...#']);
  });

  it('preserves a single mask unchanged', () => {
    const a = maskFrom(['.#.', '###'], [5, 7]);
    const merged = mergeBitmapGeometries([a]) as BitmapGeometry;
    expect(merged.origin).toEqual(a.origin);
    expect(render(merged, 10, 10)).toEqual(render(a, 10, 10));
  });

  it('returns null for an empty input list', () => {
    expect(mergeBitmapGeometries([])).toBeNull();
  });
});

describe('bitmapGeometryToPolygons', () => {
  it('traces a rectangle to its four corners', () => {
    const g = maskFrom(['####', '####', '####']);
    const polys = bitmapGeometryToPolygons(g);
    expect(polys).toHaveLength(1);
    expect(polys[0].interiors).toBeUndefined();
    // The boundary runs along pixel edges, so a 4x3 block spans 0..4 / 0..3.
    const sorted = [...polys[0].exterior].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    expect(sorted).toEqual([
      [0, 0],
      [0, 3],
      [4, 0],
      [4, 3],
    ]);
  });

  it('keeps the offset of a mask that is not at the origin', () => {
    const g = maskFrom(['##', '##'], [10, 20]);
    const [poly] = bitmapGeometryToPolygons(g);
    for (const [x, y] of poly.exterior) {
      expect(x).toBeGreaterThanOrEqual(10);
      expect(y).toBeGreaterThanOrEqual(20);
    }
  });

  it('emits an interior ring for a hole', () => {
    const g = maskFrom(['#####', '#...#', '#.#.#', '#...#', '#####']);
    const polys = bitmapGeometryToPolygons(g);
    expect(polys).toHaveLength(2); // outer ring + the isolated pixel inside it
    const outer = polys.find(p => p.interiors?.length) as PolygonGeometry;
    expect(outer).toBeDefined();
    expect(outer.interiors).toHaveLength(1);
  });

  it('emits one polygon per disconnected blob', () => {
    const g = maskFrom(['#..#', '#..#']);
    expect(bitmapGeometryToPolygons(g)).toHaveLength(2);
  });

  it('round-trips exactly when simplification is off', () => {
    const rows = ['..###...', '.#####..', '.#####..', '..###...'];
    const g = maskFrom(rows);
    const [poly] = bitmapGeometryToPolygons(g, 0);
    const back = polygonToBitmapGeometry(poly) as BitmapGeometry;
    expect(render(back, 8, 4)).toEqual(rows);
  });

  it('simplification drops staircase steps but keeps the corners', () => {
    const g = maskFrom(['#####', '#####', '#####']);
    const [raw] = bitmapGeometryToPolygons(g, 0);
    const [simplified] = bitmapGeometryToPolygons(g);
    expect(raw.exterior.length).toBeGreaterThan(4);
    expect(simplified.exterior).toHaveLength(4);
  });

  it('flattens slanted edges instead of keeping their staircases', () => {
    // The default tolerance exists to erase these. A rotated rectangle has four
    // corners and nothing else, so anything beyond a handful of vertices is
    // staircase that survived.
    for (const deg of [5, 20, 45, 70]) {
      const a = (deg * Math.PI) / 180;
      const exterior = (
        [
          [-80, -30],
          [80, -30],
          [80, 30],
          [-80, 30],
        ] as Array<[number, number]>
      ).map(
        ([x, y]) =>
          [
            140 + x * Math.cos(a) - y * Math.sin(a),
            140 + x * Math.sin(a) + y * Math.cos(a),
          ] as [number, number]
      );
      const mask = polygonToBitmapGeometry({exterior}, {width: 280, height: 280});
      const [poly] = bitmapGeometryToPolygons(mask as BitmapGeometry);
      expect(poly.exterior.length).toBeGreaterThanOrEqual(4);
      expect(poly.exterior.length).toBeLessThanOrEqual(10);
    }
  });

  it('keeps a one-pixel bar whole rather than simplifying it away', () => {
    // At the default tolerance a 1px bar's ring collapses below a triangle, so
    // the traced outline is kept as-is. Unsimplified is fine; deleted is not.
    const g = maskFrom(['############']);
    const [poly] = bitmapGeometryToPolygons(g);
    expect(poly.exterior.length).toBeGreaterThanOrEqual(3);
    expect(polygonToBitmapGeometry(poly)).not.toBeNull();
  });

  it('keeps a sliver too thin to survive its own tolerance', () => {
    // A 1px-wide bar really is "within 1px of a line"; simplifying it away
    // would delete the object, so the traced ring must be kept instead.
    const g = maskFrom(['####']);
    const [poly] = bitmapGeometryToPolygons(g, 4);
    expect(poly.exterior.length).toBeGreaterThanOrEqual(3);
    expect(polygonToBitmapGeometry(poly)).not.toBeNull();
  });
});

describe('polygonToBitmapGeometry', () => {
  it('fills a simple square', () => {
    const poly: PolygonGeometry = {
      exterior: [
        [1, 1],
        [4, 1],
        [4, 3],
        [1, 3],
      ],
    };
    const g = polygonToBitmapGeometry(poly) as BitmapGeometry;
    expect(g.origin).toEqual([1, 1]);
    expect(render(g, 5, 4)).toEqual(['.....', '.###.', '.###.', '.....']);
  });

  it('cuts out interior rings', () => {
    const poly: PolygonGeometry = {
      exterior: [
        [0, 0],
        [5, 0],
        [5, 5],
        [0, 5],
      ],
      interiors: [
        [
          [2, 2],
          [3, 2],
          [3, 3],
          [2, 3],
        ],
      ],
    };
    const g = polygonToBitmapGeometry(poly) as BitmapGeometry;
    expect(render(g, 5, 5)).toEqual(['#####', '#####', '##.##', '#####', '#####']);
  });

  it('clips to the image bounds', () => {
    const poly: PolygonGeometry = {
      exterior: [
        [-5, -5],
        [3, -5],
        [3, 2],
        [-5, 2],
      ],
    };
    const g = polygonToBitmapGeometry(poly, {width: 4, height: 4}) as BitmapGeometry;
    expect(g.origin).toEqual([0, 0]);
    expect(render(g, 4, 4)).toEqual(['###.', '###.', '....', '....']);
  });

  it('returns null when the polygon lies fully outside the image', () => {
    const poly: PolygonGeometry = {
      exterior: [
        [-10, -10],
        [-5, -10],
        [-5, -5],
      ],
    };
    expect(polygonToBitmapGeometry(poly, {width: 10, height: 10})).toBeNull();
  });

  it('returns null for a degenerate ring', () => {
    expect(
      polygonToBitmapGeometry({
        exterior: [
          [0, 0],
          [1, 1],
        ],
      })
    ).toBeNull();
  });
});
