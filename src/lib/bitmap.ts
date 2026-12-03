import type {BitmapGeometry} from '@/types/dataset';

export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Axis-aligned block of whole pixels, in bitmap coordinates. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The part of `rect` that lies inside the bitmap frame, snapped outward to
 * whole pixels. Returns null when the two do not overlap.
 */
export function clipRect(bitmap: Bitmap, rect: PixelRect): PixelRect | null {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(bitmap.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(bitmap.height, Math.ceil(rect.y + rect.height));
  if (x1 <= x0 || y1 <= y0) {
    return null;
  }
  return {x: x0, y: y0, width: x1 - x0, height: y1 - y0};
}

export function createBitmap(width: number, height: number): Bitmap {
  return {width, height, data: new Uint8Array(width * height)};
}

export function cloneBitmap(bitmap: Bitmap): Bitmap {
  return {
    width: bitmap.width,
    height: bitmap.height,
    data: new Uint8Array(bitmap.data),
  };
}

function paintDisk(
  bitmap: Bitmap,
  cx: number,
  cy: number,
  radius: number,
  value: number
): void {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(bitmap.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(bitmap.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dy * dy <= r2) {
        bitmap.data[y * bitmap.width + x] = value;
      }
    }
  }
}

export function paintCircle(
  bitmap: Bitmap,
  x: number,
  y: number,
  radius: number
): void {
  paintDisk(bitmap, x, y, radius, 1);
}

export function eraseCircle(
  bitmap: Bitmap,
  x: number,
  y: number,
  radius: number
): void {
  paintDisk(bitmap, x, y, radius, 0);
}

/**
 * Stroke a segment by painting overlapping disks. Used to avoid gaps between
 * mouse samples when the cursor moves fast.
 *
 * Returns the block of pixels the stroke may have changed, clipped to the
 * frame, or null when the stroke lies entirely outside it. Every pixel outside
 * that block is untouched, so a caller that mirrors the bitmap somewhere else
 * (the stroke preview) only has to refresh that block.
 */
export function paintStroke(
  bitmap: Bitmap,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  erase = false
): PixelRect | null {
  const fn = erase ? eraseCircle : paintCircle;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, Math.floor(radius / 2));
  const count = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    fn(bitmap, x0 + dx * t, y0 + dy * t, radius);
  }
  // Same span `paintDisk` scans for a disk, taken over both ends of the segment.
  const left = Math.floor(Math.min(x0, x1) - radius);
  const top = Math.floor(Math.min(y0, y1) - radius);
  const right = Math.ceil(Math.max(x0, x1) + radius);
  const bottom = Math.ceil(Math.max(y0, y1) + radius);
  return clipRect(bitmap, {
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
  });
}

/**
 * Axis-aligned tight bounding box of nonzero pixels. Returns null for empty
 * bitmaps.
 */
export function maskBounds(bitmap: Bitmap): {
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  let minX = bitmap.width;
  let minY = bitmap.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < bitmap.height; y++) {
    for (let x = 0; x < bitmap.width; x++) {
      if (bitmap.data[y * bitmap.width + x]) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return {x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1};
}

/**
 * Crop a full-frame mask to its tight nonzero bounds and pack it into a
 * BitmapGeometry (origin + RLE payload). Returns null for an empty mask.
 * Shared by the brush stroke commit and the magic-wand result path.
 */
export function bitmapToTightGeometry(bitmap: Bitmap): BitmapGeometry | null {
  const bounds = maskBounds(bitmap);
  if (!bounds) return null;
  const cropped = createBitmap(bounds.width, bounds.height);
  for (let y = 0; y < bounds.height; y++) {
    for (let x = 0; x < bounds.width; x++) {
      cropped.data[y * bounds.width + x] =
        bitmap.data[(bounds.y + y) * bitmap.width + (bounds.x + x)];
    }
  }
  return {
    origin: [bounds.x, bounds.y],
    data: encodeRLE(cropped),
    width: bounds.width,
    height: bounds.height,
  };
}

/**
 * Binary run-length encoding. Walks pixels row-major, emits alternating run
 * lengths starting with the count of 0 pixels. Runs are packed as base-128
 * varints to keep the string compact, then base64-encoded.
 */
export function encodeRLE(bitmap: Bitmap): string {
  const runs: number[] = [];
  let current = 0;
  let run = 0;
  const n = bitmap.data.length;
  for (let i = 0; i < n; i++) {
    const v = bitmap.data[i] ? 1 : 0;
    if (v === current) {
      run++;
    } else {
      runs.push(run);
      current = v;
      run = 1;
    }
  }
  runs.push(run);

  const bytes: number[] = [];
  for (const r of runs) {
    let value = r;
    while (value >= 0x80) {
      bytes.push((value & 0x7f) | 0x80);
      value >>>= 7;
    }
    bytes.push(value & 0x7f);
  }
  return toBase64(new Uint8Array(bytes));
}

export function decodeRLE(rle: string, width: number, height: number): Bitmap {
  const bytes = fromBase64(rle);
  const runs: number[] = [];
  let value = 0;
  let shift = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      runs.push(value >>> 0);
      value = 0;
      shift = 0;
    } else {
      shift += 7;
    }
  }
  const bitmap = createBitmap(width, height);
  let current = 0;
  let idx = 0;
  for (const run of runs) {
    if (current === 1) {
      for (let i = 0; i < run; i++) bitmap.data[idx + i] = 1;
    }
    idx += run;
    current = 1 - current;
  }
  return bitmap;
}

/**
 * Convert a bitmap mask + color into an ImageData buffer with premultiplied
 * alpha. Pixels outside the mask are fully transparent.
 */
export function bitmapToImageData(
  bitmap: Bitmap,
  color: {r: number; g: number; b: number; a: number}
): ImageData {
  const buf = new Uint8ClampedArray(bitmap.width * bitmap.height * 4);
  for (let i = 0; i < bitmap.data.length; i++) {
    if (bitmap.data[i]) {
      buf[i * 4] = color.r;
      buf[i * 4 + 1] = color.g;
      buf[i * 4 + 2] = color.b;
      buf[i * 4 + 3] = color.a;
    }
  }
  return new ImageData(buf, bitmap.width, bitmap.height);
}

/**
 * `bitmapToImageData` for one block of the bitmap: the result holds exactly the
 * pixels `bitmapToImageData` would give for `rect`. `rect` must lie inside the
 * frame (see `clipRect`). Lets the stroke preview repaint only what a stroke
 * touched instead of the whole frame.
 */
export function bitmapRegionToImageData(
  bitmap: Bitmap,
  rect: PixelRect,
  color: {r: number; g: number; b: number; a: number}
): ImageData {
  const buf = new Uint8ClampedArray(rect.width * rect.height * 4);
  for (let row = 0; row < rect.height; row++) {
    let src = (rect.y + row) * bitmap.width + rect.x;
    let dst = row * rect.width * 4;
    for (let col = 0; col < rect.width; col++) {
      if (bitmap.data[src]) {
        buf[dst] = color.r;
        buf[dst + 1] = color.g;
        buf[dst + 2] = color.b;
        buf[dst + 3] = color.a;
      }
      src++;
      dst += 4;
    }
  }
  return new ImageData(buf, rect.width, rect.height);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(s: string): Uint8Array {
  const binary = atob(s);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Fill a polygon ring into a fresh full-frame mask (even-odd scanline fill).
 *
 * Used to land an agent's mask polygon on a `bitmap` class. Deliberately not
 * canvas-based: the editor runs this off the main thread's paint path and the
 * unit tests run in jsdom, where a 2D context is a stub. Coordinates are image
 * pixels and may be fractional or outside the frame — the scan clamps instead
 * of rejecting, so a mask touching the border is not lost.
 *
 * Returns null when the ring has fewer than 3 points.
 */
export function rasterizePolygon(
  ring: Array<[number, number]>,
  width: number,
  height: number
): Bitmap | null {
  if (ring.length < 3 || width <= 0 || height <= 0) return null;
  const bitmap = createBitmap(width, height);

  // Only scan the rows the polygon actually covers.
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of ring) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(height - 1, Math.ceil(maxY));

  const crossings: number[] = [];
  for (let y = y0; y <= y1; y++) {
    // Sample at the pixel centre so a horizontal edge sitting exactly on an
    // integer row can't produce a degenerate (tangent) crossing pair.
    const scanY = y + 0.5;
    crossings.length = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[(i + 1) % ring.length];
      // Half-open edge test: counts each vertex once, so shared vertices
      // between two edges don't double-count and invert the inside/outside.
      if (ay <= scanY ? by > scanY : by <= scanY) {
        crossings.push(ax + ((scanY - ay) / (by - ay)) * (bx - ax));
      }
    }
    if (crossings.length < 2) continue;
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const startX = Math.max(0, Math.ceil(crossings[i] - 0.5));
      const endX = Math.min(width - 1, Math.floor(crossings[i + 1] - 0.5));
      const row = y * width;
      for (let x = startX; x <= endX; x++) {
        bitmap.data[row + x] = 1;
      }
    }
  }
  return bitmap;
}
