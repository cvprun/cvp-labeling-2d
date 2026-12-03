import {describe, expect, it} from 'vitest';

import type {PolygonGeometry} from '@/types/dataset';

import {signedRingArea} from '@/lib/geometry';
import {
  cleanupPolygon,
  fitLine,
  isSimpleRing,
  regularizeRing,
  segmentsIntersect,
  simplifyOpen,
  simplifyRing,
  simplifyRingIndices,
  snapDirection,
} from '@/lib/polygon-cleanup';

import type {Point2D, Ring} from '@/lib/geometry';

/** The lattice boundary of an axis-aligned block, one vertex per pixel edge. */
const RECT_RING: Ring = [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
  [4, 0],
  [4, 1],
  [4, 2],
  [4, 3],
  [3, 3],
  [2, 3],
  [1, 3],
  [0, 3],
  [0, 2],
  [0, 1],
];

/** A 1px-wide bar: legitimately "within 1px of a line", so it must survive. */
const THIN_BAR: Ring = [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
  [4, 0],
  [4, 1],
  [3, 1],
  [2, 1],
  [1, 1],
  [0, 1],
];

/** Walk each edge of a corner list, dropping points every `step` pixels. */
function densify(corners: Ring, step: number): Ring {
  const out: Ring = [];
  for (let i = 0; i < corners.length; i++) {
    const [ax, ay] = corners[i];
    const [bx, by] = corners[(i + 1) % corners.length];
    const count = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < count; k++) {
      const t = k / count;
      out.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  }
  return out;
}

/** An axis-aligned rectangle whose edge samples wobble by ±amp. */
function noisyRect(w: number, h: number, step: number, amp: number): Ring {
  const out: Ring = [];
  let k = 0;
  const j = () => (k++ % 2 === 0 ? amp : -amp);
  for (let x = 0; x < w; x += step) out.push([x, j()]);
  for (let y = 0; y < h; y += step) out.push([w + j(), y]);
  for (let x = w; x > 0; x -= step) out.push([x, h + j()]);
  for (let y = h; y > 0; y -= step) out.push([j(), y]);
  return out;
}

/** Lattice staircase approximating a 45 degree edge, excluding `to`. */
function staircase45(from: Point2D, to: Point2D): Ring {
  const out: Ring = [];
  const sx = Math.sign(to[0] - from[0]);
  const sy = Math.sign(to[1] - from[1]);
  const steps = Math.abs(to[0] - from[0]);
  let [x, y] = from;
  for (let i = 0; i < steps; i++) {
    out.push([x, y]);
    x += sx;
    out.push([x, y]);
    y += sy;
  }
  return out;
}

function circleRing(cx: number, cy: number, r: number, n: number): Ring {
  const out: Ring = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** Direction of the edge leaving vertex i, in degrees. */
function edgeAngle(ring: Ring, i: number): number {
  const [ax, ay] = ring[i];
  const [bx, by] = ring[(i + 1) % ring.length];
  return (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
}

/** Smallest angle between two edge directions, ignoring which way each runs. */
function angleBetween(a: number, b: number): number {
  const diff = Math.abs(((a - b) % 180) + 180) % 180;
  return Math.min(diff, 180 - diff);
}

function distance(a: Point2D, b: Point2D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

describe('simplifyOpen', () => {
  it('reduces a straight chain to its endpoints', () => {
    const chain: Ring = [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ];
    expect(simplifyOpen(chain, 0.5)).toEqual([
      [0, 0],
      [3, 0],
    ]);
  });

  it('leaves a 45 degree staircase standing at a half-pixel tolerance', () => {
    // The steps of a lattice staircase sit 1/sqrt(2) = 0.707px off the diagonal
    // they approximate, not the half pixel a pixel-centre argument suggests, so
    // a 0.5px tolerance cannot erase them.
    const stair: Ring = [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
      [2, 2],
      [3, 2],
      [3, 3],
      [4, 3],
      [4, 4],
    ];
    expect(simplifyOpen(stair, 0.5).length).toBeGreaterThan(2);
    expect(simplifyOpen(stair, 0.75)).toEqual([
      [0, 0],
      [4, 4],
    ]);
  });

  it('needs nearly a whole pixel on a shallow staircase', () => {
    // A 1:3 slope steps 0.949px away from its own chord — the flatter the edge,
    // the closer the worst deviation creeps to a full pixel.
    const stair: Ring = [
      [0, 0],
      [3, 0],
      [3, 1],
      [6, 1],
      [6, 2],
      [9, 2],
      [9, 3],
    ];
    expect(simplifyOpen(stair, 0.9).length).toBeGreaterThan(2);
    expect(simplifyOpen(stair, 1)).toEqual([
      [0, 0],
      [9, 3],
    ]);
  });

  it('returns chains of two or fewer points untouched', () => {
    const pair: Ring = [
      [0, 0],
      [5, 5],
    ];
    expect(simplifyOpen(pair, 10)).toEqual(pair);
  });
});

describe('simplifyRing', () => {
  it('reduces a traced rectangle to its four corners', () => {
    expect(simplifyRing(RECT_RING, 0.5)).toEqual([
      [0, 0],
      [4, 0],
      [4, 3],
      [0, 3],
    ]);
  });

  it('keeps a ring the tolerance would dissolve below a triangle', () => {
    // Simplifying a 1px bar away would delete the object, so the traced ring
    // has to survive intact.
    expect(simplifyRing(THIN_BAR, 4)).toEqual(THIN_BAR);
  });

  it('leaves a triangle and a zero tolerance alone', () => {
    const tri: Ring = [
      [0, 0],
      [4, 0],
      [0, 4],
    ];
    expect(simplifyRing(tri, 2)).toEqual(tri);
    expect(simplifyRing(RECT_RING, 0)).toEqual(RECT_RING);
  });
});

describe('simplifyRingIndices', () => {
  it('names the same vertices simplifyRing returns', () => {
    // The straightening pass recovers the original run between two corners, so
    // the two functions must agree on which corners those are.
    for (const epsilon of [0, 0.25, 0.5, 1, 3]) {
      const indices = simplifyRingIndices(RECT_RING, epsilon);
      expect(indices.map(i => RECT_RING[i])).toEqual(simplifyRing(RECT_RING, epsilon));
    }
  });

  it('reports indices in ascending order within the input', () => {
    expect(simplifyRingIndices(RECT_RING, 0.5)).toEqual([0, 4, 7, 11]);
  });
});

describe('segmentsIntersect', () => {
  it('finds a proper crossing', () => {
    expect(segmentsIntersect([0, 0], [4, 4], [0, 4], [4, 0])).toBe(true);
  });

  it('rejects segments that miss each other', () => {
    expect(segmentsIntersect([0, 0], [1, 0], [0, 2], [1, 2])).toBe(false);
  });

  it('counts a shared endpoint', () => {
    expect(segmentsIntersect([0, 0], [2, 2], [2, 2], [4, 0])).toBe(true);
  });

  it('counts collinear overlap but not collinear separation', () => {
    expect(segmentsIntersect([0, 0], [4, 0], [2, 0], [6, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [1, 0], [3, 0], [6, 0])).toBe(false);
  });
});

describe('isSimpleRing', () => {
  it('accepts a square and a triangle', () => {
    expect(
      isSimpleRing([
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
      ])
    ).toBe(true);
    expect(
      isSimpleRing([
        [0, 0],
        [4, 0],
        [0, 4],
      ])
    ).toBe(true);
  });

  it('rejects a bow tie', () => {
    expect(
      isSimpleRing([
        [0, 0],
        [4, 4],
        [4, 0],
        [0, 4],
      ])
    ).toBe(false);
  });

  it('rejects a ring with fewer than 3 vertices', () => {
    expect(
      isSimpleRing([
        [0, 0],
        [4, 4],
      ])
    ).toBe(false);
  });
});

describe('fitLine', () => {
  it('recovers a vertical edge, which ordinary least squares cannot', () => {
    const line = fitLine([
      [5, 0],
      [5, 1],
      [5, 2],
      [5, 3],
    ]);
    expect(line).not.toBeNull();
    expect(Math.abs((line as {d: Point2D}).d[0])).toBeLessThan(1e-9);
    expect(Math.abs((line as {d: Point2D}).d[1])).toBeCloseTo(1, 9);
  });

  it('averages noise away instead of following it', () => {
    // Every sample is 0.4px off the x axis, alternating sides; the fit has to
    // come back horizontal rather than zig-zagging between them.
    const noisy: Ring = [];
    for (let x = 0; x <= 20; x++) noisy.push([x, x % 2 === 0 ? 0.4 : -0.4]);
    const line = fitLine(noisy) as {m: Point2D; d: Point2D};
    expect(Math.abs(line.d[1])).toBeLessThan(0.05);
    expect(line.m[1]).toBeCloseTo(0, 1);
  });

  it('returns null when the points carry no direction', () => {
    expect(
      fitLine([
        [3, 3],
        [3, 3],
      ])
    ).toBeNull();
    expect(fitLine([[3, 3]])).toBeNull();
  });
});

describe('snapDirection', () => {
  it('pulls a near-right angle onto the grid', () => {
    const snapped = snapDirection([Math.cos(1.6), Math.sin(1.6)], 0, 'right', 5);
    const deg = (Math.atan2(snapped[1], snapped[0]) * 180) / Math.PI;
    expect(deg).toBeCloseTo(90, 6);
  });

  it('leaves a direction that is nowhere near the grid alone', () => {
    const d: Point2D = [Math.cos(0.6), Math.sin(0.6)]; // ~34 degrees
    expect(snapDirection(d, 0, 'right', 5)).toEqual(d);
  });

  it('does nothing when snapping is off', () => {
    const d: Point2D = [Math.cos(0.02), Math.sin(0.02)];
    expect(snapDirection(d, 0, 'off', 5)).toEqual(d);
  });
});

describe('regularizeRing', () => {
  const IDEAL_RECT: Ring = [
    [0, 0],
    [40, 0],
    [40, 20],
    [0, 20],
  ];

  it('rebuilds a noisy rectangle as four straight edges', () => {
    const ring = noisyRect(40, 20, 2, 0.4);
    const out = regularizeRing(ring, {mode: 'regularize', tolerance: 1.5});
    expect(out).toHaveLength(4);
    for (const ideal of IDEAL_RECT) {
      expect(Math.min(...out.map(p => distance(p, ideal)))).toBeLessThan(1);
    }
    // Plain simplification would hand back four of the wobbling samples, so the
    // two ends of an edge would disagree by up to 2 * amp. Fitting a line to
    // the whole run is what makes them line up.
    const sorted = [...out].sort((p, q) => p[1] - q[1]);
    expect(Math.abs(sorted[0][1] - sorted[1][1])).toBeLessThan(0.2);
  });

  it('rebuilds a 45 degree staircase as straight diagonals', () => {
    const diamond: Ring = [
      ...staircase45([0, 20], [20, 0]),
      ...staircase45([20, 0], [40, 20]),
      ...staircase45([40, 20], [20, 40]),
      ...staircase45([20, 40], [0, 20]),
    ];
    const out = regularizeRing(diamond, {mode: 'regularize', tolerance: 1.5});
    expect(out).toHaveLength(4);
    for (const ideal of [
      [0, 20],
      [20, 0],
      [40, 20],
      [20, 40],
    ] as Ring) {
      expect(Math.min(...out.map(p => distance(p, ideal)))).toBeLessThan(1.5);
    }
    // The four edges alternate between the two diagonals, so each one has to
    // land on 45 or on 135 degrees.
    for (let i = 0; i < 4; i++) {
      const a = edgeAngle(out, i);
      expect(Math.min(angleBetween(a, 45), angleBetween(a, 135))).toBeLessThan(2);
    }
  });

  it('thins a circle without flattening it into a fallback', () => {
    const ring = circleRing(30, 30, 20, 64);
    const out = regularizeRing(ring, {mode: 'regularize', tolerance: 1.5});
    expect(out.length).toBeGreaterThanOrEqual(3);
    expect(out.length).toBeLessThan(ring.length);
    expect(isSimpleRing(out)).toBe(true);
    for (const p of out) {
      expect(distance(p, [30, 30])).toBeGreaterThan(14);
      expect(distance(p, [30, 30])).toBeLessThan(26);
    }
  });

  it('squares up a slightly skewed quadrilateral when asked', () => {
    // Edges sit ~2.9 degrees off being a rectangle; snapping should make every
    // corner a true right angle, and it has to do so relative to the shape's
    // own dominant edge rather than rotating the whole thing upright.
    const skewed = densify(
      [
        [0, 0],
        [100, 5],
        [95, 55],
        [-5, 50],
      ],
      2
    );
    const plain = regularizeRing(skewed, {mode: 'regularize', tolerance: 0.5});
    const snapped = regularizeRing(skewed, {
      mode: 'regularize',
      tolerance: 0.5,
      angleSnap: 'right',
    });
    expect(plain).toHaveLength(4);
    expect(snapped).toHaveLength(4);

    const worstPlain = Math.max(
      ...[0, 1, 2, 3].map(i =>
        Math.abs(angleBetween(edgeAngle(plain, i), edgeAngle(plain, (i + 1) % 4)) - 90)
      )
    );
    const worstSnapped = Math.max(
      ...[0, 1, 2, 3].map(i =>
        Math.abs(
          angleBetween(edgeAngle(snapped, i), edgeAngle(snapped, (i + 1) % 4)) - 90
        )
      )
    );
    expect(worstPlain).toBeGreaterThan(1);
    expect(worstSnapped).toBeLessThan(0.5);
    // Squared up against itself: the long edge keeps its own tilt.
    expect(angleBetween(edgeAngle(snapped, 0), 0)).toBeGreaterThan(1);
  });

  it('refuses to snap an edge that is nowhere near the grid', () => {
    const trapezoid = densify(
      [
        [0, 0],
        [100, 0],
        [60, 50],
        [0, 50],
      ],
      2
    );
    const out = regularizeRing(trapezoid, {
      mode: 'regularize',
      tolerance: 0.5,
      angleSnap: 'right',
    });
    expect(out).toHaveLength(4);
    const slanted = out.map((_, i) => edgeAngle(out, i)).map(a => angleBetween(a, 0));
    // The slanted edge sits ~51 degrees off the dominant direction; it must not
    // have been dragged onto 0 or 90.
    expect(Math.max(...slanted)).toBeGreaterThan(30);
  });

  it('folds neighbours that turned out to be the same edge', () => {
    // A straight top edge interrupted by a 2 degree kink: Douglas-Peucker keeps
    // the kink as a corner, and the fold is what removes it.
    const kinked = densify(
      [
        [0, 0],
        [50, 0],
        [100, 1.7],
        [100, 40],
        [0, 40],
      ],
      2
    );
    const out = regularizeRing(kinked, {mode: 'regularize', tolerance: 0.2});
    expect(simplifyRing(kinked, 0.2).length).toBeGreaterThan(4);
    expect(out).toHaveLength(4);
  });

  it('hands back the simplified ring when the tolerance would dissolve it', () => {
    expect(regularizeRing(THIN_BAR, {mode: 'regularize', tolerance: 4})).toEqual(
      THIN_BAR
    );
  });

  it('never returns a ring that crosses itself or turns inside out', () => {
    // Adversarial input for the self-intersection and winding guards is hard to
    // construct directly, so the invariant they exist to protect is asserted
    // across a battery of shapes instead.
    const star: Ring = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = i % 2 === 0 ? 30 : 12;
      star.push([50 + r * Math.cos(a), 50 + r * Math.sin(a)]);
    }
    const shapes: Ring[] = [
      RECT_RING,
      THIN_BAR,
      noisyRect(40, 20, 2, 0.4),
      circleRing(30, 30, 20, 64),
      densify(star, 1),
    ];
    for (const shape of shapes) {
      for (const tolerance of [0.25, 1.5, 4]) {
        for (const angleSnap of ['off', 'right', 'octant'] as const) {
          const out = regularizeRing(shape, {mode: 'regularize', tolerance, angleSnap});
          expect(out.length).toBeGreaterThanOrEqual(3);
          expect(isSimpleRing(out)).toBe(true);
          const before = signedRingArea(simplifyRing(shape, tolerance));
          const after = signedRingArea(out);
          if (before !== 0) expect(Math.sign(after)).toBe(Math.sign(before));
        }
      }
    }
  });
});

describe('cleanupPolygon', () => {
  it('simplifies the exterior and every hole, and counts what it saved', () => {
    const poly: PolygonGeometry = {
      exterior: RECT_RING,
      interiors: [RECT_RING.map(([x, y]) => [x + 10, y + 10] as Point2D)],
    };
    const {geometry, stats} = cleanupPolygon(poly, {mode: 'simplify', tolerance: 0.5});
    expect(geometry.exterior).toHaveLength(4);
    expect(geometry.interiors).toHaveLength(1);
    expect(geometry.interiors?.[0]).toHaveLength(4);
    expect(stats.before).toBe(RECT_RING.length * 2);
    expect(stats.after).toBe(8);
    expect(stats.fellBack).toBe(false);
  });

  it('straightens every ring in regularize mode', () => {
    const ring = noisyRect(40, 20, 2, 0.4);
    const poly: PolygonGeometry = {
      exterior: ring,
      interiors: [ring.map(([x, y]) => [x * 0.25 + 12, y * 0.25 + 6] as Point2D)],
    };
    const {geometry, stats} = cleanupPolygon(poly, {
      mode: 'regularize',
      tolerance: 1.5,
    });
    expect(geometry.exterior).toHaveLength(4);
    expect(geometry.interiors?.[0].length).toBeGreaterThanOrEqual(3);
    expect(stats.before).toBe(ring.length * 2);
    expect(stats.after).toBeLessThan(stats.before);
  });

  it('omits interiors when the polygon has none', () => {
    const {geometry} = cleanupPolygon(
      {exterior: RECT_RING},
      {mode: 'simplify', tolerance: 0.5}
    );
    expect(geometry.interiors).toBeUndefined();
  });

  it('flags a ring it had to leave alone', () => {
    for (const mode of ['simplify', 'regularize'] as const) {
      const {geometry, stats} = cleanupPolygon(
        {exterior: THIN_BAR},
        {mode, tolerance: 4}
      );
      expect(geometry.exterior).toEqual(THIN_BAR);
      expect(stats.fellBack).toBe(true);
      expect(stats.after).toBe(stats.before);
    }
  });
});
