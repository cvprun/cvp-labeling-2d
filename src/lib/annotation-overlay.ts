import type {
  BitmapGeometry,
  EllipseGeometry,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
} from '@/types/dataset';

import {
  alphaHex,
  annotationColor,
  hex6,
  type AnnotationColorMode,
  type ColorClass,
} from '@/lib/annotation-color';
import {decodeRLE} from '@/lib/bitmap';

/**
 * Bakes an annotation set into a transparent PNG that lines up with a sample's
 * thumbnail, so the sample list can show what was labelled by stacking one
 * image over another — no geometry in the list query, no per-cell canvas work.
 *
 * The overlay is rendered at the image's own aspect ratio. The list must give
 * it the exact sizing and object-fit it gives the thumbnail underneath, since
 * that is the only thing keeping the two aligned.
 */

/** Longest edge of the generated overlay, in pixels. Big enough for the
 *  largest grid cell, small enough to stay a cheap upload. */
const OVERLAY_MAX_SIZE = 512;

/** Stroke width in overlay pixels. Constant regardless of source image size, so
 *  outlines stay visible on a thumbnail rather than scaling into invisibility. */
const OVERLAY_STROKE = 1.5;

/** An annotation as the overlay needs it — a structural subset of both the
 *  editor's and the server's shape, so either can be passed in. */
export interface OverlayAnnotation {
  id: string;
  classId: string;
  geometryType: string;
  geometry: unknown;
}

export interface OverlayOptions {
  /** Source image dimensions; the overlay keeps this aspect ratio. */
  imageSize: {width: number; height: number};
  classes: readonly ColorClass[];
  /** Display settings, mirroring the canvas so the overlay matches the editor. */
  objectOpacity: number;
  fillMode: 'fill' | 'outline';
  colorMode: AnnotationColorMode;
  maxSize?: number;
}

/**
 * Draw the annotations onto a canvas scaled to the thumbnail. Returns null when
 * there is nothing to draw or the image size is unknown — callers treat that as
 * "this sample has no overlay" and remove any stale one.
 */
export function renderAnnotationOverlay(
  annotations: OverlayAnnotation[],
  opts: OverlayOptions
): HTMLCanvasElement | null {
  const {imageSize, classes, objectOpacity, fillMode, colorMode} = opts;
  if (imageSize.width <= 0 || imageSize.height <= 0) return null;
  if (annotations.length === 0) return null;

  const maxSize = opts.maxSize ?? OVERLAY_MAX_SIZE;
  // Never scale up: a small image gains nothing from a bigger overlay.
  const scale = Math.min(1, maxSize / Math.max(imageSize.width, imageSize.height));
  const width = Math.max(1, Math.round(imageSize.width * scale));
  const height = Math.max(1, Math.round(imageSize.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Draw in image coordinates and let the transform do the shrinking, so every
  // geometry below reads exactly like its canvas counterpart.
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const stroke = OVERLAY_STROKE / scale;

  // Masks read as a solid region rather than an outline, so they get the same
  // boosted opacity the canvas gives them instead of the shape fill alpha.
  const maskOpacity = Math.max(0.15, Math.min(1, objectOpacity * 2));

  let drew = false;
  for (const a of annotations) {
    const color = hex6(annotationColor(a.id, a.classId, classes, colorMode));
    const fill = fillMode === 'outline' ? null : `${color}${alphaHex(objectOpacity)}`;
    if (drawAnnotation(ctx, a, {color, fill, stroke, maskOpacity})) drew = true;
  }
  return drew ? canvas : null;
}

/** Render the overlay straight to a PNG blob. Null when there is nothing to
 *  draw, or when the browser refuses to encode. */
export async function renderAnnotationOverlayBlob(
  annotations: OverlayAnnotation[],
  opts: OverlayOptions
): Promise<Blob | null> {
  const canvas = renderAnnotationOverlay(annotations, opts);
  if (!canvas) return null;
  return new Promise<Blob | null>(resolve => {
    canvas.toBlob(blob => resolve(blob), 'image/png');
  });
}

interface DrawStyle {
  color: string;
  fill: string | null;
  stroke: number;
  /** Alpha 0..1 for mask pixels — see drawBitmap. */
  maskOpacity: number;
}

/** Returns whether anything was actually painted. */
function drawAnnotation(
  ctx: CanvasRenderingContext2D,
  a: OverlayAnnotation,
  style: DrawStyle
): boolean {
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.stroke;

  switch (a.geometryType) {
    case 'rectangle':
    case 'rotated_rectangle': {
      const g = a.geometry as RectangleGeometry;
      ctx.save();
      // A rotated rectangle turns about its own origin, matching Konva's Rect.
      ctx.translate(g.x, g.y);
      ctx.rotate((((g.rotation ?? 0) as number) * Math.PI) / 180);
      ctx.beginPath();
      ctx.rect(0, 0, g.width, g.height);
      paint(ctx, style);
      ctx.restore();
      return true;
    }
    case 'ellipse': {
      const g = a.geometry as EllipseGeometry;
      ctx.beginPath();
      ctx.ellipse(
        g.cx,
        g.cy,
        Math.abs(g.rx),
        Math.abs(g.ry),
        (((g.rotation ?? 0) as number) * Math.PI) / 180,
        0,
        Math.PI * 2
      );
      paint(ctx, style);
      return true;
    }
    case 'polygon': {
      const g = a.geometry as PolygonGeometry;
      if (g.exterior.length < 3) return false;
      ctx.beginPath();
      tracePath(ctx, g.exterior, true);
      // Interior rings are cut out by the even-odd rule, the same way the canvas
      // renders a polygon with holes.
      for (const ring of g.interiors ?? []) {
        if (ring.length >= 3) tracePath(ctx, ring, true);
      }
      if (style.fill) {
        ctx.fillStyle = style.fill;
        ctx.fill('evenodd');
      }
      ctx.stroke();
      return true;
    }
    case 'polyline': {
      const g = a.geometry as PolylineGeometry;
      if (g.points.length < 2) return false;
      ctx.beginPath();
      tracePath(ctx, g.points, false);
      ctx.stroke();
      return true;
    }
    case 'point': {
      const g = a.geometry as PointGeometry;
      ctx.beginPath();
      ctx.arc(g.x, g.y, style.stroke * 2, 0, Math.PI * 2);
      ctx.fillStyle = style.color;
      ctx.fill();
      return true;
    }
    case 'keypoints': {
      const g = a.geometry as KeypointsGeometry;
      if (!g.nodes?.length) return false;
      // Edges first so the joints sit on top of them.
      ctx.beginPath();
      for (const [from, to] of g.edges ?? []) {
        const a1 = g.nodes[from];
        const b1 = g.nodes[to];
        if (!a1 || !b1) continue;
        ctx.moveTo(a1.x, a1.y);
        ctx.lineTo(b1.x, b1.y);
      }
      ctx.stroke();
      ctx.fillStyle = style.color;
      for (const node of g.nodes) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, style.stroke * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }
    case 'bitmap': {
      const g = a.geometry as BitmapGeometry;
      return drawBitmap(ctx, g, style);
    }
    default:
      // Label-only rows and geometries the 2D editor does not draw have nothing
      // to show on a thumbnail.
      return false;
  }
}

function paint(ctx: CanvasRenderingContext2D, style: DrawStyle): void {
  if (style.fill) {
    ctx.fillStyle = style.fill;
    ctx.fill();
  }
  ctx.stroke();
}

function tracePath(
  ctx: CanvasRenderingContext2D,
  points: Array<[number, number]>,
  close: boolean
): void {
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (close) ctx.closePath();
}

/**
 * Masks are painted through an offscreen canvas at their own pixel size, then
 * scaled in one drawImage — filling each mask pixel as a scaled rect instead
 * would cost a fill per pixel.
 */
function drawBitmap(
  ctx: CanvasRenderingContext2D,
  g: BitmapGeometry,
  style: DrawStyle
): boolean {
  if (g.width <= 0 || g.height <= 0) return false;
  const mask = decodeRLE(g.data, g.width, g.height);
  const off = document.createElement('canvas');
  off.width = g.width;
  off.height = g.height;
  const offCtx = off.getContext('2d');
  if (!offCtx) return false;

  const rgb = hexToRgb(style.color);
  if (!rgb) return false;
  const alpha = Math.round(style.maskOpacity * 255);
  const buf = new Uint8ClampedArray(g.width * g.height * 4);
  let any = false;
  for (let i = 0; i < mask.data.length; i++) {
    if (!mask.data[i]) continue;
    any = true;
    buf[i * 4] = rgb.r;
    buf[i * 4 + 1] = rgb.g;
    buf[i * 4 + 2] = rgb.b;
    buf[i * 4 + 3] = alpha;
  }
  if (!any) return false;
  offCtx.putImageData(new ImageData(buf, g.width, g.height), 0, 0);
  ctx.drawImage(off, g.origin[0], g.origin[1], g.width, g.height);
  return true;
}

function hexToRgb(hex: string): {r: number; g: number; b: number} | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return {r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255};
}
