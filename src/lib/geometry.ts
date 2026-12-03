export type Point2D = [number, number];
export type Ring = Point2D[];

/**
 * Ray-casting point-in-polygon test. Returns true when point is strictly
 * inside the ring (boundary counts as outside for simplicity).
 */
export function pointInRing(ring: Ring, x: number, y: number): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * True when the point is inside the polygon's exterior and not inside any
 * existing interior ring (i.e. in the filled area, not a hole).
 */
export function pointInPolygon(
  exterior: Ring,
  interiors: Ring[] | undefined,
  x: number,
  y: number
): boolean {
  if (!pointInRing(exterior, x, y)) return false;
  if (interiors) {
    for (const ring of interiors) {
      if (pointInRing(ring, x, y)) return false;
    }
  }
  return true;
}

/**
 * Signed shoelace area in screen coordinates (y-down). Positive result =
 * clockwise winding, negative = counter-clockwise.
 */
export function signedRingArea(ring: Ring): number {
  let sum = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

export function ringArea(ring: Ring): number {
  return Math.abs(signedRingArea(ring));
}

export function isClockwise(ring: Ring): boolean {
  return signedRingArea(ring) > 0;
}
