import {describe, expect, it} from 'vitest';

import {
  bitmapRegionToImageData,
  bitmapToImageData,
  clipRect,
  createBitmap,
  decodeRLE,
  encodeRLE,
  eraseCircle,
  maskBounds,
  paintCircle,
  paintStroke,
  rasterizePolygon,
  type Bitmap,
  type PixelRect,
} from '@/lib/bitmap';

/** Deterministic PRNG (mulberry32) so the randomized cases replay exactly. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stroke whose ends may fall well outside a `width` x `height` frame. */
function randomStroke(random: () => number, width: number, height: number) {
  const coordinate = (size: number) => random() * (size + 40) - 20;
  return {
    x0: coordinate(width),
    y0: coordinate(height),
    x1: coordinate(width),
    y1: coordinate(height),
    radius: 0.5 + random() * 9,
    erase: random() < 0.4,
  };
}

function contains(rect: PixelRect, x: number, y: number): boolean {
  return (
    x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height
  );
}

function randomBitmap(random: () => number, width: number, height: number): Bitmap {
  const bitmap = createBitmap(width, height);
  for (let i = 0; i < bitmap.data.length; i++) {
    bitmap.data[i] = random() < 0.5 ? 1 : 0;
  }
  return bitmap;
}

const COLOR = {r: 10, g: 20, b: 30, a: 180};

describe('bitmap', () => {
  it('createBitmap produces empty data of the correct size', () => {
    const b = createBitmap(4, 3);
    expect(b.width).toBe(4);
    expect(b.height).toBe(3);
    expect(b.data.length).toBe(12);
    expect(b.data.every(v => v === 0)).toBe(true);
  });

  it('paintCircle sets pixels inside the disk', () => {
    const b = createBitmap(10, 10);
    paintCircle(b, 5, 5, 2);
    expect(b.data[5 * 10 + 5]).toBe(1);
    expect(b.data[0]).toBe(0);
  });

  it('eraseCircle clears pixels', () => {
    const b = createBitmap(10, 10);
    paintCircle(b, 5, 5, 3);
    eraseCircle(b, 5, 5, 3);
    expect(b.data.every(v => v === 0)).toBe(true);
  });

  it('paintStroke fills a continuous segment', () => {
    const b = createBitmap(20, 20);
    paintStroke(b, 2, 10, 18, 10, 1);
    // Every pixel along the stroke line should be painted.
    for (let x = 3; x <= 17; x++) {
      expect(b.data[10 * 20 + x]).toBe(1);
    }
  });

  it('paintStroke reports the block of an in-frame stroke', () => {
    const b = createBitmap(20, 20);
    // Disks of radius 1 from x=2..18 on row 10: the scanned span is 1..19 x 9..11.
    expect(paintStroke(b, 2, 10, 18, 10, 1)).toEqual({
      x: 1,
      y: 9,
      width: 19,
      height: 3,
    });
    // A single dab reports the square around its disk.
    expect(paintStroke(b, 5, 5, 5, 5, 2)).toEqual({x: 3, y: 3, width: 5, height: 5});
  });

  it('paintStroke clips the reported block to the frame', () => {
    const b = createBitmap(20, 20);
    expect(paintStroke(b, -4, 3, 6, 3, 2)).toEqual({x: 0, y: 1, width: 9, height: 5});
    expect(paintStroke(b, 15, 18, 30, 40, 2)).toEqual({
      x: 13,
      y: 16,
      width: 7,
      height: 4,
    });
  });

  it('paintStroke reports nothing for a stroke outside the frame', () => {
    const b = createBitmap(20, 20);
    paintCircle(b, 10, 10, 4);
    const before = b.data.slice();
    expect(paintStroke(b, -30, -30, -10, -12, 3)).toBeNull();
    expect(paintStroke(b, 40, 5, 60, 5, 3, true)).toBeNull();
    expect(b.data).toEqual(before);
  });

  it('paintStroke changes no pixel outside the block it reports', () => {
    const random = seededRandom(20261129);
    const b = createBitmap(40, 30);
    let changedPixels = 0;
    for (let round = 0; round < 400; round++) {
      const s = randomStroke(random, b.width, b.height);
      const before = b.data.slice();
      const rect = paintStroke(b, s.x0, s.y0, s.x1, s.y1, s.radius, s.erase);
      if (rect) {
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.width).toBeGreaterThan(0);
        expect(rect.height).toBeGreaterThan(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(b.width);
        expect(rect.y + rect.height).toBeLessThanOrEqual(b.height);
      }
      const escaped: Array<[number, number]> = [];
      for (let i = 0; i < b.data.length; i++) {
        if (b.data[i] === before[i]) {
          continue;
        }
        changedPixels++;
        const x = i % b.width;
        const y = Math.floor(i / b.width);
        if (!rect || !contains(rect, x, y)) {
          escaped.push([x, y]);
        }
      }
      expect(escaped).toEqual([]);
    }
    // The rounds really painted and erased, so the check above was not vacuous.
    expect(changedPixels).toBeGreaterThan(1000);
  });

  it('clipRect keeps the part of a block inside the frame', () => {
    const b = createBitmap(20, 10);
    const inside = {x: 3, y: 2, width: 5, height: 4};
    expect(clipRect(b, inside)).toEqual(inside);
    expect(clipRect(b, {x: -4, y: -2, width: 10, height: 6})).toEqual({
      x: 0,
      y: 0,
      width: 6,
      height: 4,
    });
    expect(clipRect(b, {x: 15, y: 7, width: 30, height: 30})).toEqual({
      x: 15,
      y: 7,
      width: 5,
      height: 3,
    });
    expect(clipRect(b, {x: -100, y: -100, width: 500, height: 500})).toEqual({
      x: 0,
      y: 0,
      width: 20,
      height: 10,
    });
  });

  it('clipRect snaps fractional edges outward', () => {
    const b = createBitmap(20, 10);
    expect(clipRect(b, {x: 2.5, y: 1.25, width: 3, height: 2})).toEqual({
      x: 2,
      y: 1,
      width: 4,
      height: 3,
    });
  });

  it('clipRect returns null when the block misses the frame', () => {
    const b = createBitmap(20, 10);
    expect(clipRect(b, {x: 20, y: 0, width: 5, height: 5})).toBeNull();
    expect(clipRect(b, {x: 0, y: 10, width: 5, height: 5})).toBeNull();
    expect(clipRect(b, {x: -8, y: 2, width: 8, height: 5})).toBeNull();
    expect(clipRect(b, {x: 4, y: 4, width: 0, height: 3})).toBeNull();
  });

  it('bitmapToImageData colors mask pixels and leaves the rest transparent', () => {
    const b = createBitmap(3, 2);
    b.data.set([1, 0, 0, 0, 1, 1]);
    const image = bitmapToImageData(b, COLOR);
    expect([image.width, image.height]).toEqual([3, 2]);
    expect(Array.from(image.data)).toEqual([
      ...[10, 20, 30, 180],
      ...[0, 0, 0, 0],
      ...[0, 0, 0, 0],
      ...[0, 0, 0, 0],
      ...[10, 20, 30, 180],
      ...[10, 20, 30, 180],
    ]);
  });

  it('bitmapRegionToImageData gives the same pixels as that block of the full image', () => {
    const random = seededRandom(7);
    const b = randomBitmap(random, 23, 17);
    const full = bitmapToImageData(b, COLOR);
    const blocks: PixelRect[] = [
      {x: 0, y: 0, width: 23, height: 17},
      {x: 0, y: 0, width: 1, height: 1},
      {x: 22, y: 16, width: 1, height: 1},
      {x: 5, y: 3, width: 9, height: 6},
      {x: 0, y: 11, width: 23, height: 2},
      {x: 19, y: 0, width: 4, height: 17},
    ];
    for (const rect of blocks) {
      const region = bitmapRegionToImageData(b, rect, COLOR);
      expect([region.width, region.height]).toEqual([rect.width, rect.height]);
      const expected: number[] = [];
      for (let y = rect.y; y < rect.y + rect.height; y++) {
        const start = (y * b.width + rect.x) * 4;
        expected.push(...full.data.subarray(start, start + rect.width * 4));
      }
      expect(Array.from(region.data)).toEqual(expected);
    }
  });

  it('repainting only the reported blocks matches repainting the whole frame', () => {
    // The stroke preview keeps one canvas and repaints just the block each
    // stroke reports. `mirror` stands in for that canvas: after every stroke it
    // must hold exactly what a full-frame conversion of the bitmap would.
    const random = seededRandom(424242);
    const b = createBitmap(48, 36);
    const mirror = new Uint8ClampedArray(b.width * b.height * 4);
    for (let round = 0; round < 300; round++) {
      const s = randomStroke(random, b.width, b.height);
      const rect = paintStroke(b, s.x0, s.y0, s.x1, s.y1, s.radius, s.erase);
      if (rect) {
        const region = bitmapRegionToImageData(b, rect, COLOR);
        for (let row = 0; row < rect.height; row++) {
          const from = row * rect.width * 4;
          mirror.set(
            region.data.subarray(from, from + rect.width * 4),
            ((rect.y + row) * b.width + rect.x) * 4
          );
        }
      }
      expect(mirror).toEqual(bitmapToImageData(b, COLOR).data);
    }
    expect(b.data.some(v => v === 1)).toBe(true);
  });

  it('encodeRLE + decodeRLE round-trips arbitrary masks', () => {
    const b = createBitmap(32, 32);
    paintCircle(b, 16, 16, 10);
    const rle = encodeRLE(b);
    const back = decodeRLE(rle, 32, 32);
    expect(back.data).toEqual(b.data);
  });

  it('encodeRLE handles empty mask', () => {
    const b = createBitmap(16, 16);
    const rle = encodeRLE(b);
    const back = decodeRLE(rle, 16, 16);
    expect(back.data.every(v => v === 0)).toBe(true);
  });

  it('encodeRLE handles fully filled mask', () => {
    const b = createBitmap(8, 8);
    b.data.fill(1);
    const rle = encodeRLE(b);
    const back = decodeRLE(rle, 8, 8);
    expect(back.data.every(v => v === 1)).toBe(true);
  });

  it('maskBounds returns null for empty bitmap', () => {
    const b = createBitmap(10, 10);
    expect(maskBounds(b)).toBeNull();
  });

  it('maskBounds returns tight bounds of painted area', () => {
    const b = createBitmap(20, 20);
    b.data[5 * 20 + 7] = 1;
    b.data[10 * 20 + 12] = 1;
    const bounds = maskBounds(b);
    expect(bounds).toEqual({x: 7, y: 5, width: 6, height: 6});
  });
  it('rasterizePolygon fills a rectangular ring', () => {
    const mask = rasterizePolygon(
      [
        [2, 2],
        [8, 2],
        [8, 6],
        [2, 6],
      ],
      12,
      12
    )!;
    expect(mask).not.toBeNull();
    // Pixel centres inside the ring are set; ones outside are not.
    expect(mask.data[3 * 12 + 4]).toBe(1);
    expect(mask.data[5 * 12 + 7]).toBe(1);
    expect(mask.data[1 * 12 + 4]).toBe(0);
    expect(mask.data[3 * 12 + 9]).toBe(0);
    expect(maskBounds(mask)).toEqual({x: 2, y: 2, width: 6, height: 4});
  });

  it('rasterizePolygon leaves the notch of a concave ring empty', () => {
    // A 'U' shape: the gap between the two legs must stay unfilled.
    const mask = rasterizePolygon(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [7, 10],
        [7, 3],
        [3, 3],
        [3, 10],
        [0, 10],
      ],
      12,
      12
    )!;
    expect(mask.data[1 * 12 + 5]).toBe(1); // the bar across the top
    expect(mask.data[6 * 12 + 5]).toBe(0); // inside the notch
    expect(mask.data[6 * 12 + 1]).toBe(1); // left leg
    expect(mask.data[6 * 12 + 8]).toBe(1); // right leg
  });

  it('rasterizePolygon clamps a ring that runs past the frame', () => {
    const mask = rasterizePolygon(
      [
        [-5, -5],
        [4, -5],
        [4, 4],
        [-5, 4],
      ],
      8,
      8
    )!;
    expect(mask.data[0]).toBe(1);
    expect(mask.data[3 * 8 + 3]).toBe(1);
    expect(mask.data[3 * 8 + 5]).toBe(0);
    expect(maskBounds(mask)).toEqual({x: 0, y: 0, width: 4, height: 4});
  });

  it('rasterizePolygon rejects a degenerate ring', () => {
    expect(
      rasterizePolygon(
        [
          [0, 0],
          [1, 1],
        ],
        4,
        4
      )
    ).toBeNull();
  });
});
