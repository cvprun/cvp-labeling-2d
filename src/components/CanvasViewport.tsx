import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';

import Konva from 'konva';
import {
  Circle,
  Ellipse,
  Group,
  Image as KonvaImage,
  Label as KonvaLabel,
  Tag as KonvaTag,
  Layer,
  Line,
  Rect,
  Shape,
  Stage,
  Text as KonvaText,
  Transformer,
} from 'react-konva';

import {alphaHex, classColor, hex6, instanceColor} from '@/lib/annotation-color';
import {
  bitmapRegionToImageData,
  bitmapToImageData,
  bitmapToTightGeometry,
  clipRect,
  cloneBitmap,
  createBitmap,
  decodeRLE,
  paintStroke,
  type Bitmap,
  type PixelRect,
} from '@/lib/bitmap';
import {pointInRing} from '@/lib/geometry';
import {cycleVisibility, nodeVisibility} from '@/lib/keypoint-visibility';
import {
  beginEditGesture,
  DISPLAY_DEFAULTS,
  endEditGesture,
  type DrawingState,
  type EditorAnnotation,
  type EditorTool,
  type SelectMode,
} from '@/store/annotation-editor';
import type {
  BitmapGeometry,
  ClassDef,
  EllipseGeometry,
  KeypointNode,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
} from '@/types/dataset';

import type {KonvaEventObject} from 'konva/lib/Node';

// Restrict Konva node dragging to the left button only (default is [0, 1] =
// left + middle). The middle button is reserved for panning the viewport, so it
// must never start a shape/stage drag.
Konva.dragButtons = [0];

// Node id of the invisible proxy rect the group transformer attaches to.
const GROUP_TRANSFORM_ID = '__group_transform__';

// Single-selection geometries that have no native transformer of their own, so
// they borrow the group proxy box (same 8 resize anchors) to scale every
// vertex/joint at once. Box-like shapes (rectangle/ellipse) attach directly.
const PROXY_TRANSFORM_GEOMS = new Set<string>(['polygon', 'polyline', 'keypoints']);

// Above this many on-screen vertices a selected polygon/polyline swaps its
// interactive per-vertex handles (two Konva nodes per vertex) for a single
// non-interactive dot pass — mounting and redrawing thousands of handle nodes
// is what made selecting a dense polygon stall. Zooming in brings the visible
// count under the cap and restores full vertex editing.
const MAX_VERTEX_HANDLES = 400;

// Zoomed far out, a dense ring packs its vertices into a few screen pixels, so
// the handles pile into an unreadable blob and the midpoint "insert" handles
// land underneath them — clicking adds a point nobody asked for. Both handle
// kinds are therefore gated on *screen* distance (image distance x scale), which
// keeps the on-screen density constant at every zoom level: an edge shorter than
// MIN_MID_EDGE_SCREEN_PX gets no midpoint handle (its midpoint would sit inside
// the two vertex handles), and a vertex closer than MIN_VERTEX_GAP_SCREEN_PX to
// the previous drawn one is skipped entirely. Skipped handles are also skipped
// Konva nodes, so zooming out gets cheaper rather than more expensive. Zooming
// in spreads the ring back out and every handle returns.
const MIN_MID_EDGE_SCREEN_PX = 24;
const MIN_VERTEX_GAP_SCREEN_PX = 9;

interface CanvasViewportProps {
  imageUrl?: string;
  videoUrl?: string;
  videoCurrentFrame?: number;
  videoFps?: number;
  onVideoLoaded?: (meta: {
    width: number;
    height: number;
    duration: number;
    totalFrames: number;
    fps: number;
  }) => void;
  imageSize?: {width: number; height: number};
  stageSize?: {width: number; height: number};
  scale?: number;
  position?: {x: number; y: number};
  annotations?: EditorAnnotation[];
  classes?: ClassDef[];
  selectedIds?: string[];
  activeTool?: EditorTool;
  activeClassId?: string | null;
  drawingState?: DrawingState | null;
  onScaleChange?: (scale: number) => void;
  onPositionChange?: (position: {x: number; y: number}) => void;
  onImageLoad?: (size: {width: number; height: number}) => void;
  onSelectAnnotation?: (id: string | null, mode: SelectMode) => void;
  /** Rubber-band selection result: `additive` merges into the current
   *  selection (Shift-drag), otherwise it replaces it. */
  onSelectIds?: (ids: string[], additive: boolean) => void;
  /** Comment tool: drop a review pin at the clicked image-space point. */
  onPlaceComment?: (x: number, y: number) => void;
  onAddRectangle?: (geometry: RectangleGeometry, classId: string) => void;
  /** Adds a rotated bounding box (OBB); same geometry shape as a rectangle. */
  onAddRotatedRectangle?: (geometry: RectangleGeometry, classId: string) => void;
  onAddEllipse?: (geometry: EllipseGeometry, classId: string) => void;
  onUpdateEllipse?: (id: string, geometry: EllipseGeometry) => void;
  onAddPolygon?: (geometry: PolygonGeometry, classId: string) => void;
  onAddPolyline?: (geometry: PolylineGeometry, classId: string) => void;
  onAddPoint?: (geometry: PointGeometry, classId: string) => void;
  onAddKeypoints?: (geometry: KeypointsGeometry, classId: string) => void;
  onUpdateKeypoints?: (id: string, geometry: KeypointsGeometry) => void;
  onAddBitmap?: (geometry: BitmapGeometry, classId: string) => void;
  onUpdateRectangle?: (id: string, geometry: RectangleGeometry) => void;
  onUpdatePolygon?: (id: string, geometry: PolygonGeometry) => void;
  onUpdatePolyline?: (id: string, geometry: PolylineGeometry) => void;
  onUpdatePoint?: (id: string, geometry: PointGeometry) => void;
  onUpdateBitmap?: (id: string, geometry: BitmapGeometry) => void;
  /** Right-click on the canvas — passes the screen position, the image-space
   *  cursor point, and the annotation under the cursor (null on empty canvas). */
  onContextMenu?: (info: {
    x: number;
    y: number;
    imageX: number | null;
    imageY: number | null;
    annotationId: string | null;
  }) => void;
  /** Translate every selected object by an image-space delta (group move). */
  onMoveSelection?: (dx: number, dy: number) => void;
  brushSize?: number;
  showGrid?: boolean;
  gridSize?: number;
  objectOpacity?: number;
  showLabels?: boolean;
  fillMode?: 'fill' | 'outline';
  colorMode?: 'class' | 'instance';
  onStartDrawing?: (state: DrawingState) => void;
  onUpdateDrawing?: (patch: Partial<DrawingState>) => void;
  onEndDrawing?: () => void;
  onCursorChange?: (point: {x: number; y: number} | null) => void;
}

const ZOOM_STEP = 1.1;
const MIN_SCALE = 0.1;
const MAX_SCALE = 10;

function clampScale(scale: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
}

/**
 * Axis-aligned box for a rectangle/ellipse dragged from `origin` to `cur`.
 * `square` forces equal width/height (square or circle); `fromCenter` treats
 * the origin as the center instead of a corner.
 */
function shapeBox(
  origin: [number, number],
  cur: {x: number; y: number},
  square: boolean,
  fromCenter: boolean
): {x: number; y: number; w: number; h: number} {
  let dx = cur.x - origin[0];
  let dy = cur.y - origin[1];
  if (square) {
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    dx = dx < 0 ? -m : m;
    dy = dy < 0 ? -m : m;
  }
  const hw = Math.abs(dx);
  const hh = Math.abs(dy);
  if (fromCenter) {
    return {x: origin[0] - hw, y: origin[1] - hh, w: hw * 2, h: hh * 2};
  }
  return {
    x: Math.min(origin[0], origin[0] + dx),
    y: Math.min(origin[1], origin[1] + dy),
    w: hw,
    h: hh,
  };
}

interface SkeletonTemplate {
  nodes: string[];
  edges: Array<[number, number]>;
  /** Schematic joint positions from the preset, used to drop the whole skeleton
   *  at once so the labeler can then nudge the joints instead of click-placing
   *  each node. */
  layout?: Array<[number, number]>;
  /** Joint diameter (schematic px) from the preset; scaled with the layout. */
  pointSize?: number;
  /** Bone stroke width (schematic px) from the preset; scaled with the layout. */
  lineWidth?: number;
}

/** Read a class's keypoint skeleton template from its settings JSONB, if any. */
function classSkeleton(
  classes: ClassDef[],
  classId: string | null
): SkeletonTemplate | null {
  if (!classId) return null;
  const raw = classes.find(c => c.id === classId)?.settings?.skeleton;
  if (!raw || typeof raw !== 'object') return null;
  const skel = raw as Partial<SkeletonTemplate>;
  if (!Array.isArray(skel.nodes) || skel.nodes.length === 0) return null;
  const layout =
    Array.isArray(skel.layout) &&
    skel.layout.length === skel.nodes.length &&
    skel.layout.every(
      p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === 'number')
    )
      ? (skel.layout as Array<[number, number]>)
      : undefined;
  return {
    nodes: skel.nodes.map(String),
    edges: Array.isArray(skel.edges)
      ? skel.edges.filter(
          (e): e is [number, number] =>
            Array.isArray(e) && e.length === 2 && e.every(n => typeof n === 'number')
        )
      : [],
    layout,
    pointSize: typeof skel.pointSize === 'number' ? skel.pointSize : undefined,
    lineWidth: typeof skel.lineWidth === 'number' ? skel.lineWidth : undefined,
  };
}

/**
 * Place every joint of a templated skeleton at once, centered on the click. The
 * schematic layout (or a fallback circle) is scaled so the skeleton spans a
 * sensible fraction of the image, ready to be fine-tuned by dragging the nodes.
 */
function layoutSkeletonAt(
  template: SkeletonTemplate,
  center: {x: number; y: number},
  imageSize: {width: number; height: number}
): KeypointsGeometry {
  const count = template.nodes.length;
  const layout: Array<[number, number]> =
    template.layout ??
    Array.from({length: count}, (_, i) => {
      const angle = (i / Math.max(count, 1)) * Math.PI * 2 - Math.PI / 2;
      return [Math.cos(angle), Math.sin(angle)] as [number, number];
    });
  const xs = layout.map(p => p[0]);
  const ys = layout.map(p => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  // Target on-image size: ~30% of the smaller side, clamped to a usable range.
  const base = Math.min(imageSize.width || 512, imageSize.height || 512);
  const target = Math.min(400, Math.max(60, base * 0.3));
  const scale = target / Math.max(spanX, spanY);
  // The preset's point/line sizes are in schematic px; scale them by the same
  // factor as the layout so the on-image skeleton keeps the tuned proportions.
  const pointSize =
    typeof template.pointSize === 'number' ? template.pointSize * scale : undefined;
  const lineWidth =
    typeof template.lineWidth === 'number' ? template.lineWidth * scale : undefined;
  return {
    nodes: layout.map(([x, y], i) => ({
      x: center.x + (x - cx) * scale,
      y: center.y + (y - cy) * scale,
      visibility: 2 as const,
      name: template.nodes[i],
    })),
    edges: template.edges,
    ...(pointSize !== undefined ? {pointSize} : {}),
    ...(lineWidth !== undefined ? {lineWidth} : {}),
  };
}

/** Image-space anchor for an annotation's text label, or null if not labelable. */
function annotationAnchor(a: EditorAnnotation): {x: number; y: number} | null {
  switch (a.geometryType) {
    case 'rectangle':
    case 'rotated_rectangle': {
      const g = a.geometry as RectangleGeometry;
      return {x: g.x, y: g.y};
    }
    case 'ellipse': {
      const g = a.geometry as EllipseGeometry;
      return {x: g.cx - g.rx, y: g.cy - g.ry};
    }
    case 'polygon': {
      const g = a.geometry as PolygonGeometry;
      return g.exterior.length ? {x: g.exterior[0][0], y: g.exterior[0][1]} : null;
    }
    case 'polyline': {
      const g = a.geometry as PolylineGeometry;
      return g.points.length ? {x: g.points[0][0], y: g.points[0][1]} : null;
    }
    case 'point': {
      const g = a.geometry as PointGeometry;
      return {x: g.x, y: g.y};
    }
    case 'keypoints': {
      const g = a.geometry as KeypointsGeometry;
      return g.nodes.length ? {x: g.nodes[0].x, y: g.nodes[0].y} : null;
    }
    case 'bitmap': {
      const g = a.geometry as BitmapGeometry;
      return {x: g.origin[0], y: g.origin[1]};
    }
    default:
      return null;
  }
}

/** Axis-aligned image-space bounds for an annotation, or null if not boundable. */
function annotationBounds(
  a: EditorAnnotation
): {minX: number; minY: number; maxX: number; maxY: number} | null {
  const fromPoints = (pts: Array<[number, number]>) => {
    if (pts.length === 0) return null;
    // A plain loop, not Math.min(...spread): dense polygons can carry thousands
    // of vertices and spreading them allocates two arrays per call.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return {minX, minY, maxX, maxY};
  };
  switch (a.geometryType) {
    case 'rectangle':
    case 'rotated_rectangle': {
      const g = a.geometry as RectangleGeometry;
      const rot = g.rotation ?? 0;
      // Konva rotates the rect about its top-left origin (g.x, g.y). The
      // axis-aligned bounds must wrap the rotated corners, not the unrotated box.
      if (!rot) {
        return {minX: g.x, minY: g.y, maxX: g.x + g.width, maxY: g.y + g.height};
      }
      const rad = (rot * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const corners: Array<[number, number]> = (
        [
          [0, 0],
          [g.width, 0],
          [g.width, g.height],
          [0, g.height],
        ] as Array<[number, number]>
      ).map(([lx, ly]) => [g.x + lx * cos - ly * sin, g.y + lx * sin + ly * cos]);
      return fromPoints(corners)!;
    }
    case 'ellipse': {
      const g = a.geometry as EllipseGeometry;
      // Rotation is about the ellipse center: project the two rotated semi-axes
      // onto each screen axis to get the axis-aligned half-extents.
      const rad = ((g.rotation ?? 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const hx = Math.hypot(g.rx * cos, g.ry * sin);
      const hy = Math.hypot(g.rx * sin, g.ry * cos);
      return {
        minX: g.cx - hx,
        minY: g.cy - hy,
        maxX: g.cx + hx,
        maxY: g.cy + hy,
      };
    }
    case 'polygon':
      return fromPoints((a.geometry as PolygonGeometry).exterior);
    case 'polyline':
      return fromPoints((a.geometry as PolylineGeometry).points);
    case 'point': {
      const g = a.geometry as PointGeometry;
      return {minX: g.x, minY: g.y, maxX: g.x, maxY: g.y};
    }
    case 'keypoints':
      return fromPoints((a.geometry as KeypointsGeometry).nodes.map(n => [n.x, n.y]));
    case 'bitmap': {
      const g = a.geometry as BitmapGeometry;
      return {
        minX: g.origin[0],
        minY: g.origin[1],
        maxX: g.origin[0] + g.width,
        maxY: g.origin[1] + g.height,
      };
    }
    default:
      return null;
  }
}

function hexToRgb(hex: string): {r: number; g: number; b: number} {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map(c => c + c)
          .join('')
      : normalized;
  const n = parseInt(full.slice(0, 6) || '22c55e', 16);
  return {r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff};
}

// Alpha of a painted mask pixel, shared by committed masks and the stroke preview.
const MASK_ALPHA = 180;

function bitmapToCanvas(
  data: string,
  width: number,
  height: number,
  color: string
): HTMLCanvasElement {
  const bmp = decodeRLE(data, width, height);
  const {r, g, b} = hexToRgb(color);
  const imageData = bitmapToImageData(bmp, {r, g, b, a: MASK_ALPHA});
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** The canvas an in-progress brush/eraser stroke is previewed on. */
interface StrokePreview {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  /** Hex color the canvas is painted in right now. */
  color: string;
}

function CanvasViewport({
  imageUrl,
  videoUrl,
  videoCurrentFrame = 0,
  videoFps = 30,
  onVideoLoaded,
  imageSize = {width: 0, height: 0},
  stageSize = {width: 800, height: 600},
  scale = 1,
  position = {x: 0, y: 0},
  annotations = [],
  classes = [],
  selectedIds = [],
  activeTool = 'select',
  activeClassId = null,
  drawingState = null,
  onScaleChange,
  onPositionChange,
  onImageLoad,
  onSelectAnnotation,
  onSelectIds,
  onPlaceComment,
  onAddRectangle,
  onAddRotatedRectangle,
  onAddEllipse,
  onUpdateEllipse,
  onAddPolygon,
  onAddPolyline,
  onAddPoint,
  onAddKeypoints,
  onUpdateKeypoints,
  onAddBitmap,
  onUpdateRectangle,
  onUpdatePolygon,
  onUpdatePolyline,
  onUpdatePoint,
  onUpdateBitmap,
  onContextMenu,
  onMoveSelection,
  onStartDrawing,
  onUpdateDrawing,
  onEndDrawing,
  onCursorChange,
  brushSize = 16,
  showGrid = false,
  gridSize = 50,
  objectOpacity = DISPLAY_DEFAULTS.objectOpacity,
  showLabels = DISPLAY_DEFAULTS.showLabels,
  fillMode = DISPLAY_DEFAULTS.fillMode,
  colorMode = DISPLAY_DEFAULTS.colorMode,
}: CanvasViewportProps) {
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const layerRef = useRef<Konva.Layer | null>(null);
  const mediaLayerRef = useRef<Konva.Layer | null>(null);
  const [loaded, setLoaded] = useState<{url: string; img: HTMLImageElement} | null>(
    null
  );
  const image = imageUrl && loaded?.url === imageUrl ? loaded.img : null;
  // Panning is either the dedicated pan tool (drag with the left button) or a
  // middle-mouse-button drag available from any tool (handled imperatively in
  // handleMouseDown, tracked via middlePanRef).
  const isPanMode = activeTool === 'pan';
  const middlePanRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const isBrushTool = activeTool === 'brush' || activeTool === 'eraser';

  // In-progress brush/eraser stroke. Kept as refs (not state) to avoid extra
  // re-renders during drag; the preview canvas is repainted imperatively.
  const strokeBitmapRef = useRef<Bitmap | null>(null);
  const strokeTargetIdRef = useRef<string | null>(null);
  const strokeLastPointRef = useRef<{x: number; y: number} | null>(null);
  // 더블클릭 판정용: 직전 두 클릭의 이미지 좌표를 추적한다.
  const lastClickPointRef = useRef<{x: number; y: number} | null>(null);
  const prevClickPointRef = useRef<{x: number; y: number} | null>(null);
  // Live modifier state while dragging out a rectangle/ellipse: Shift constrains
  // to a square/circle, Ctrl grows from the click point as center. Tracked as a
  // ref so the preview (re-rendered each mousemove) can read the latest flags.
  const drawModRef = useRef<{square: boolean; fromCenter: boolean}>({
    square: false,
    fromCenter: false,
  });
  // Last position of the multi-select bounding box during a group drag, so each
  // drag-move applies only the incremental delta to the selection.
  const bboxDragLastRef = useRef<{x: number; y: number}>({x: 0, y: 0});
  // Origin of the multi-select group box captured when a group resize starts, so
  // transformEnd can map every selected geometry from the old box to the new one.
  const groupBoxStartRef = useRef<{x: number; y: number}>({x: 0, y: 0});
  // Rubber-band (marquee) selection while the select tool is active. The ref
  // holds the drag origin (image space) + additive flag; the state drives the
  // dashed preview rectangle. A drag that never leaves the origin is treated as
  // a plain click (deselect) instead of a marquee.
  const marqueeRef = useRef<{
    startX: number;
    startY: number;
    additive: boolean;
  } | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Brush/eraser cursor ring. Driven imperatively (ref + batchDraw) rather than
  // React state so moving the mouse with a brush tool active does NOT re-render
  // the whole canvas on every pointer event — that re-render was the source of
  // the brush-tool lag. The position ref also seeds the node's x/y on the rare
  // re-renders triggered by other state, so it never snaps back to the origin.
  const previewLayerRef = useRef<Konva.Layer | null>(null);
  const brushCursorRef = useRef<Konva.Group | null>(null);
  const brushCursorPosRef = useRef<{x: number; y: number} | null>(null);

  const updateBrushCursor = useCallback((point: {x: number; y: number} | null) => {
    brushCursorPosRef.current = point;
    const node = brushCursorRef.current;
    if (!node) return;
    if (point) {
      node.position(point);
      node.visible(true);
    } else {
      node.visible(false);
    }
    previewLayerRef.current?.batchDraw();
  }, []);
  // Cursor feedback for the select tool: 'move' while hovering a shape, and
  // 'grabbing' while a pan-drag is in flight.
  const [isOverShape, setIsOverShape] = useState(false);
  const [isStageDragging, setIsStageDragging] = useState(false);
  // Whether Ctrl/Cmd is held — drives the "remove vertex" cursor on hover.
  const [ctrlDown, setCtrlDown] = useState(false);
  // Which polygon/polyline edit handle the cursor is over, so the canvas can
  // show a contextual cursor (move a vertex, add at a midpoint, remove a vertex).
  const [hoverHandle, setHoverHandle] = useState<{
    kind: 'vertex' | 'mid';
    removable: boolean;
  } | null>(null);

  // Decode bitmap annotations into cached HTMLCanvasElements. The cache is keyed
  // by annotation id and only re-decodes when the geometry object or class color
  // actually changes — so dragging a rectangle never re-rasterizes masks.
  const bitmapCacheRef = useRef<
    Map<string, {geometry: BitmapGeometry; color: string; canvas: HTMLCanvasElement}>
  >(new Map());
  const bitmapCanvases = useMemo(() => {
    const cache = bitmapCacheRef.current;
    const result = new Map<string, HTMLCanvasElement>();
    const live = new Set<string>();
    for (const a of annotations) {
      if (a.geometryType !== 'bitmap' || a.isHidden) continue;
      live.add(a.id);
      const g = a.geometry as BitmapGeometry;
      const color = classes.find(c => c.id === a.classId)?.color ?? '#22c55e';
      const cached = cache.get(a.id);
      if (cached && cached.geometry === g && cached.color === color) {
        result.set(a.id, cached.canvas);
        continue;
      }
      try {
        const canvas = bitmapToCanvas(g.data, g.width, g.height, color);
        cache.set(a.id, {geometry: g, color, canvas});
        result.set(a.id, canvas);
      } catch {
        // Ignore bad RLE payloads.
      }
    }
    for (const id of [...cache.keys()]) {
      if (!live.has(id)) cache.delete(id);
    }
    return result;
  }, [annotations, classes]);

  // In-progress stroke preview. One canvas lives for the whole stroke: each
  // pointer event repaints only the block of pixels the stroke just touched and
  // asks the preview layer to redraw. A stroke therefore costs work in
  // proportion to the brush, not the image, and never re-renders the component.
  // (Rebuilding a whole-image canvas and setting it as state on every frame was
  // the source of the brush lag on large images.) The state holds the canvas
  // only so the <KonvaImage> mounts when a stroke starts and unmounts when it
  // ends; the ref is what the handlers paint through, so a move that arrives
  // before that render still lands on the canvas.
  const [strokePreviewCanvas, setStrokePreviewCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const strokePreviewRef = useRef<StrokePreview | null>(null);
  // The preview is painted in the active class's color, also when the stroke
  // edits a mask of another class.
  const strokeColor = activeClassId
    ? (classes.find(c => c.id === activeClassId)?.color ?? '#22c55e')
    : '#22c55e';

  // Bring `rects` of the preview canvas in line with the stroke bitmap. If the
  // active class changed mid-stroke the whole canvas is repainted in its color.
  const paintStrokePreview = useCallback(
    (rects: Array<PixelRect | null>) => {
      const bmp = strokeBitmapRef.current;
      const preview = strokePreviewRef.current;
      if (!bmp || !preview) {
        return;
      }
      const rgba = {...hexToRgb(strokeColor), a: MASK_ALPHA};
      if (preview.color !== strokeColor) {
        preview.color = strokeColor;
        preview.ctx?.putImageData(bitmapToImageData(bmp, rgba), 0, 0);
      } else {
        for (const rect of rects) {
          if (rect) {
            preview.ctx?.putImageData(
              bitmapRegionToImageData(bmp, rect, rgba),
              rect.x,
              rect.y
            );
          }
        }
      }
      previewLayerRef.current?.batchDraw();
    },
    [strokeColor]
  );

  // Start previewing the stroke bitmap on a fresh (fully transparent) canvas.
  // `rects` must cover every pixel already set in the bitmap.
  const beginStrokePreview = useCallback(
    (rects: Array<PixelRect | null>) => {
      const bmp = strokeBitmapRef.current;
      if (!bmp) {
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      strokePreviewRef.current = {
        canvas,
        ctx: canvas.getContext('2d'),
        color: strokeColor,
      };
      paintStrokePreview(rects);
      setStrokePreviewCanvas(canvas);
    },
    [strokeColor, paintStrokePreview]
  );

  const endStrokePreview = useCallback(() => {
    strokePreviewRef.current = null;
    setStrokePreviewCanvas(null);
  }, []);

  // Track Ctrl/Cmd so a polygon/polyline vertex shows a "remove" cursor on hover.
  useEffect(() => {
    const sync = (e: KeyboardEvent) => setCtrlDown(e.ctrlKey || e.metaKey);
    const clear = () => setCtrlDown(false);
    window.addEventListener('keydown', sync);
    window.addEventListener('keyup', sync);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', sync);
      window.removeEventListener('keyup', sync);
      window.removeEventListener('blur', clear);
    };
  }, []);

  // 드래그 도중 캔버스가 사라져 dragend 가 오지 않아도 undo 기록이 멈춘 채 남지 않게 한다.
  useEffect(() => endEditGesture, []);

  // Load the image
  useEffect(() => {
    if (!imageUrl) return;
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setLoaded({url: imageUrl, img});
      onImageLoad?.({width: img.naturalWidth, height: img.naturalHeight});
    };
    img.src = imageUrl;
    return () => {
      img.onload = null;
    };
  }, [imageUrl, onImageLoad]);

  // Id of an annotation whose body is being drag-moved as a whole (keypoints,
  // polygon or polyline). Their per-vertex edit handles live outside the
  // draggable shape and only update on drag end, so we hide them for the
  // duration to avoid them lagging behind the moving body.
  const [draggingBodyId, setDraggingBodyId] = useState<string | null>(null);

  // Load the video and attach metadata handler
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState<{url: string} | null>(null);
  useEffect(() => {
    if (!videoUrl) {
      videoRef.current = null;
      setVideoReady(null);
      return;
    }
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;
    videoRef.current = video;

    const handleLoaded = () => {
      const duration = video.duration || 0;
      const fallbackFps = videoFps > 0 ? videoFps : 30;
      const totalFrames = Math.max(1, Math.floor(duration * fallbackFps));
      setVideoReady({url: videoUrl});
      onImageLoad?.({width: video.videoWidth, height: video.videoHeight});
      onVideoLoaded?.({
        width: video.videoWidth,
        height: video.videoHeight,
        duration,
        totalFrames,
        fps: fallbackFps,
      });
    };
    // Konva only repaints the layer on explicit draws; without this the first
    // decoded frame never appears and the canvas stays black until a seek.
    const handleFrameReady = () => {
      mediaLayerRef.current?.batchDraw();
    };
    video.addEventListener('loadedmetadata', handleLoaded);
    video.addEventListener('loadeddata', handleFrameReady);
    video.addEventListener('canplay', handleFrameReady);
    return () => {
      video.removeEventListener('loadedmetadata', handleLoaded);
      video.removeEventListener('loadeddata', handleFrameReady);
      video.removeEventListener('canplay', handleFrameReady);
      video.src = '';
      videoRef.current = null;
    };
    // videoFps is read at load time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl, onImageLoad, onVideoLoaded]);

  // Seek video to requested frame.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoReady || videoUrl !== videoReady.url) return;
    const target = videoCurrentFrame / Math.max(1, videoFps);
    if (Math.abs(video.currentTime - target) > 1 / Math.max(1, videoFps) / 2) {
      video.currentTime = target;
    }
    const onSeeked = () => {
      mediaLayerRef.current?.batchDraw();
    };
    video.addEventListener('seeked', onSeeked);
    return () => video.removeEventListener('seeked', onSeeked);
  }, [videoCurrentFrame, videoFps, videoReady, videoUrl]);

  // Continuously repaint the media layer while a video frame is decoding so the
  // KonvaImage stays in sync without per-frame React renders.
  const videoElement =
    videoReady && videoUrl === videoReady.url ? videoRef.current : null;

  // Sync transformer with selected annotations
  useEffect(() => {
    const tr = transformerRef.current;
    const layer = layerRef.current;
    if (!tr || !layer) return;
    if (selectedIds.length === 0 || activeTool !== 'select') {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }
    // Multi-select: one group transformer scales every selected geometry via the
    // proxy box (multiSelectBox). It is hidden when a bitmap/brush is in the
    // group, since brushes can't be resized this way.
    if (selectedIds.length >= 2) {
      const hasBitmap = selectedIds.some(
        id => annotations.find(a => a.id === id)?.geometryType === 'bitmap'
      );
      const proxy = hasBitmap ? null : layer.findOne(`#${GROUP_TRANSFORM_ID}`);
      tr.nodes(proxy ? [proxy] : []);
      tr.getLayer()?.batchDraw();
      return;
    }
    // A locked (or hidden) object can't be resized, so show no anchors.
    const single = annotations.find(a => a.id === selectedIds[0]);
    if (!single || single.isLocked || single.isHidden) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }
    // Single select: box-like shapes (rectangle, rotated rectangle, ellipse)
    // attach the resize/rotate transformer directly. Polygons/polylines/keypoints
    // have no native transform, so they borrow the group proxy box (same anchors)
    // while still keeping their per-vertex/joint handles.
    const singleGt = single.geometryType;
    if (singleGt && PROXY_TRANSFORM_GEOMS.has(singleGt)) {
      const proxy = layer.findOne(`#${GROUP_TRANSFORM_ID}`);
      tr.nodes(proxy ? [proxy] : []);
      tr.getLayer()?.batchDraw();
      return;
    }
    const transformable = new Set<string>([
      'rectangle',
      'rotated_rectangle',
      'ellipse',
    ]);
    const nodes = selectedIds
      .filter(id => {
        const gt = annotations.find(a => a.id === id)?.geometryType;
        return gt !== undefined && transformable.has(gt);
      })
      .map(id => layer.findOne(`#${id}`))
      .filter((n): n is Konva.Node => !!n);
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  }, [selectedIds, activeTool, annotations]);

  const getImagePoint = useCallback(
    (e: KonvaEventObject<Event>): {x: number; y: number} | null => {
      const stage = e.target.getStage();
      if (!stage) return null;
      const pointer = stage.getPointerPosition();
      if (!pointer) return null;
      return {
        x: (pointer.x - position.x) / scale,
        y: (pointer.y - position.y) / scale,
      };
    },
    [position.x, position.y, scale]
  );

  function handleWheel(e: KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const direction = e.evt.deltaY > 0 ? 1 / ZOOM_STEP : ZOOM_STEP;
    const nextScale = clampScale(scale * direction);
    if (nextScale === scale) return;

    const mouseX = (pointer.x - position.x) / scale;
    const mouseY = (pointer.y - position.y) / scale;
    const nextPos = {
      x: pointer.x - mouseX * nextScale,
      y: pointer.y - mouseY * nextScale,
    };
    onScaleChange?.(nextScale);
    onPositionChange?.(nextPos);
  }

  function handleMouseDown(e: KonvaEventObject<MouseEvent>) {
    // Middle mouse button → pan the viewport from any tool. Tracked with window
    // listeners so the drag keeps working even if the pointer leaves the canvas.
    if (e.evt.button === 1) {
      e.evt.preventDefault();
      const stage = e.target.getStage();
      const pointer = stage?.getPointerPosition();
      if (!stage || !pointer) return;
      middlePanRef.current = {
        startX: pointer.x,
        startY: pointer.y,
        origX: position.x,
        origY: position.y,
      };
      setIsStageDragging(true);
      const rect = stage.container().getBoundingClientRect();
      const move = (ev: MouseEvent) => {
        const pan = middlePanRef.current;
        if (!pan) return;
        onPositionChange?.({
          x: pan.origX + (ev.clientX - rect.left - pan.startX),
          y: pan.origY + (ev.clientY - rect.top - pan.startY),
        });
      };
      const up = () => {
        middlePanRef.current = null;
        setIsStageDragging(false);
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      return;
    }
    if (isPanMode) return;
    const point = getImagePoint(e);
    if (!point) return;

    // Rectangle, rotated rectangle and ellipse all drag a bounding box.
    if (
      (activeTool === 'rectangle' ||
        activeTool === 'rotated-rectangle' ||
        activeTool === 'ellipse') &&
      activeClassId
    ) {
      drawModRef.current = {
        square: e.evt.shiftKey,
        fromCenter: e.evt.ctrlKey || e.evt.metaKey,
      };
      onStartDrawing?.({
        tool: activeTool,
        points: [
          [point.x, point.y],
          [point.x, point.y],
        ],
        classId: activeClassId,
      });
      return;
    }

    if (isBrushTool && imageSize.width > 0 && imageSize.height > 0) {
      // For eraser or if a bitmap annotation is selected, operate on that bitmap.
      const selectedBitmap = annotations.find(
        a => selectedIds.includes(a.id) && a.geometryType === 'bitmap' && !a.isLocked
      );
      // The eraser rubs out brush strokes: with no bitmap selected it targets the
      // one under the cursor, then falls back to the active class's bitmap, then
      // any editable bitmap — so it works without selecting a mask first.
      const coversPoint = (a: EditorAnnotation) => {
        const g = a.geometry as BitmapGeometry;
        return (
          point.x >= g.origin[0] &&
          point.y >= g.origin[1] &&
          point.x <= g.origin[0] + g.width &&
          point.y <= g.origin[1] + g.height
        );
      };
      const editableBitmaps = annotations.filter(
        a => a.geometryType === 'bitmap' && !a.isLocked && !a.isHidden
      );
      const eraserTarget =
        selectedBitmap ??
        editableBitmaps.find(coversPoint) ??
        editableBitmaps.find(a => a.classId === activeClassId) ??
        editableBitmaps[0];
      const target =
        activeTool === 'eraser'
          ? eraserTarget
          : selectedIds.length === 1
            ? selectedBitmap
            : undefined;
      // Where the mask being edited sits in the frame — the only pixels the
      // stroke bitmap starts with, so the only ones the preview has to paint.
      let maskRect: PixelRect | null = null;
      if (target) {
        const g = target.geometry as BitmapGeometry;
        const full = createBitmap(imageSize.width, imageSize.height);
        const decoded = decodeRLE(g.data, g.width, g.height);
        for (let y = 0; y < decoded.height; y++) {
          for (let x = 0; x < decoded.width; x++) {
            if (!decoded.data[y * decoded.width + x]) continue;
            const gx = g.origin[0] + x;
            const gy = g.origin[1] + y;
            if (gx < 0 || gy < 0 || gx >= full.width || gy >= full.height) continue;
            full.data[gy * full.width + gx] = 1;
          }
        }
        strokeBitmapRef.current = full;
        strokeTargetIdRef.current = target.id;
        maskRect = clipRect(full, {
          x: g.origin[0],
          y: g.origin[1],
          width: g.width,
          height: g.height,
        });
      } else if (activeTool === 'brush' && activeClassId) {
        strokeBitmapRef.current = createBitmap(imageSize.width, imageSize.height);
        strokeTargetIdRef.current = null;
      } else {
        return;
      }
      strokeLastPointRef.current = {x: point.x, y: point.y};
      const dabRect = paintStroke(
        strokeBitmapRef.current,
        point.x,
        point.y,
        point.x,
        point.y,
        brushSize / 2,
        activeTool === 'eraser'
      );
      beginStrokePreview([maskRect, dabRect]);
      return;
    }

    if (activeTool === 'select') {
      // Empty-area press starts a rubber-band selection. Actual selection (or a
      // deselect, if it turns out to be a click) is resolved on mouse up.
      if (e.target === e.target.getStage()) {
        marqueeRef.current = {
          startX: point.x,
          startY: point.y,
          // Any selection modifier means "adjust", so a missed Ctrl+click on the
          // empty canvas must leave the selection alone rather than clear it.
          additive: e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey,
        };
        setMarquee({x: point.x, y: point.y, w: 0, h: 0});
      }
    }
  }

  function handleMouseMove(e: KonvaEventObject<MouseEvent>) {
    const point = getImagePoint(e);
    onCursorChange?.(point);

    // Select tool: 'move' cursor over a shape, 'default' over empty canvas.
    if (activeTool === 'select' && !isPanMode) {
      const over = e.target !== e.target.getStage();
      setIsOverShape(prev => (prev === over ? prev : over));
    } else if (isOverShape) {
      setIsOverShape(false);
    }

    if (!point) return;

    // Grow the rubber-band rectangle from its origin toward the cursor.
    if (marqueeRef.current) {
      const {startX, startY} = marqueeRef.current;
      setMarquee({
        x: Math.min(startX, point.x),
        y: Math.min(startY, point.y),
        w: Math.abs(point.x - startX),
        h: Math.abs(point.y - startY),
      });
    }

    if (isBrushTool) {
      updateBrushCursor(point);
    }

    if (
      drawingState &&
      drawingState.tool === activeTool &&
      (activeTool === 'rectangle' ||
        activeTool === 'rotated-rectangle' ||
        activeTool === 'ellipse')
    ) {
      const origin = drawingState.points[0];
      // Remember the modifiers so the preview reflects square/center as it moves.
      drawModRef.current = {
        square: e.evt.shiftKey,
        fromCenter: e.evt.ctrlKey || e.evt.metaKey,
      };
      onUpdateDrawing?.({points: [origin, [point.x, point.y]]});
    }

    if (isBrushTool && strokeBitmapRef.current && strokeLastPointRef.current) {
      const last = strokeLastPointRef.current;
      const strokeRect = paintStroke(
        strokeBitmapRef.current,
        last.x,
        last.y,
        point.x,
        point.y,
        brushSize / 2,
        activeTool === 'eraser'
      );
      strokeLastPointRef.current = {x: point.x, y: point.y};
      paintStrokePreview([strokeRect]);
    }
  }

  // Finalize a rubber-band drag: a negligible drag is a plain click (deselect
  // unless additive), otherwise select every visible object the box overlaps.
  // Returns true when a marquee was in progress and consumed the gesture.
  function resolveMarquee(): boolean {
    if (!marqueeRef.current) return false;
    const {additive} = marqueeRef.current;
    const m = marquee;
    marqueeRef.current = null;
    setMarquee(null);
    if (!m) return true;
    const isClick = m.w * scale < 4 && m.h * scale < 4;
    if (isClick) {
      if (!additive) onSelectAnnotation?.(null, 'replace');
      return true;
    }
    const hit = annotations
      .filter(a => !a.isHidden)
      .filter(a => {
        const b = annotationBounds(a);
        return (
          !!b &&
          b.minX <= m.x + m.w &&
          b.maxX >= m.x &&
          b.minY <= m.y + m.h &&
          b.maxY >= m.y
        );
      })
      .map(a => a.id);
    onSelectIds?.(hit, additive);
    return true;
  }

  function handleMouseLeave() {
    updateBrushCursor(null);
    setIsOverShape(false);
    onCursorChange?.(null);
    resolveMarquee();
  }

  function handleMouseUp(e: KonvaEventObject<MouseEvent>) {
    if (resolveMarquee()) return;
    if (
      drawingState &&
      drawingState.tool === activeTool &&
      (activeTool === 'rectangle' ||
        activeTool === 'rotated-rectangle' ||
        activeTool === 'ellipse')
    ) {
      const point = getImagePoint(e);
      const origin = drawingState.points[0];
      const classId = drawingState.classId;
      onEndDrawing?.();
      if (!point || !classId) return;
      // Shift = square/circle, Ctrl/Cmd = grow from the click point as center.
      const {x, y, w, h} = shapeBox(
        origin,
        point,
        e.evt.shiftKey,
        e.evt.ctrlKey || e.evt.metaKey
      );
      if (w < 2 || h < 2) return;
      if (activeTool === 'ellipse') {
        onAddEllipse?.({cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2}, classId);
      } else if (activeTool === 'rotated-rectangle') {
        onAddRotatedRectangle?.({x, y, width: w, height: h, rotation: 0}, classId);
      } else {
        onAddRectangle?.({x, y, width: w, height: h}, classId);
      }
    }

    if (isBrushTool && strokeBitmapRef.current) {
      const bitmap = cloneBitmap(strokeBitmapRef.current);
      const targetId = strokeTargetIdRef.current;
      strokeBitmapRef.current = null;
      strokeTargetIdRef.current = null;
      strokeLastPointRef.current = null;
      endStrokePreview();
      const geometry = bitmapToTightGeometry(bitmap);
      if (!geometry) {
        return;
      }
      if (targetId) {
        onUpdateBitmap?.(targetId, geometry);
      } else if (activeClassId) {
        onAddBitmap?.(geometry, activeClassId);
      }
    }
  }

  function handleStageClick(e: KonvaEventObject<MouseEvent>) {
    // Konva fires 'click' for every button (unlike the DOM, which fires it only
    // for the primary button). The middle button is pan-only, so it must never
    // place a point/vertex or otherwise act like a left click.
    if (e.evt.button === 1) return;
    if (isPanMode) return;
    const point = getImagePoint(e);
    if (!point) return;

    // 직전 두 클릭의 좌표를 보관해 더블클릭 판정에 사용한다.
    prevClickPointRef.current = lastClickPointRef.current;
    lastClickPointRef.current = point;

    // Comment tool: drop a review pin. Handled on the canvas (not a DOM overlay)
    // so wheel-zoom and middle-button pan keep working while the tool is active.
    if (activeTool === 'comment') {
      onPlaceComment?.(point.x, point.y);
      return;
    }

    if (activeTool === 'point' && activeClassId) {
      onAddPoint?.({x: point.x, y: point.y}, activeClassId);
      return;
    }

    if (activeTool === 'keypoint' && activeClassId) {
      const template = classSkeleton(classes, activeClassId);
      // Templated skeletons drop all joints at once (centered on the click) so
      // the labeler can then drag them, rather than click-placing one by one.
      if (template) {
        onAddKeypoints?.(layoutSkeletonAt(template, point, imageSize), activeClassId);
        onEndDrawing?.();
        return;
      }
      // Free placement (no skeleton): keep click-to-add, finished with Enter.
      const existing = drawingState?.tool === 'keypoint' ? drawingState.points : [];
      const points = [...existing, [point.x, point.y] as [number, number]];
      if (drawingState?.tool === 'keypoint') {
        onUpdateDrawing?.({points});
      } else {
        onStartDrawing?.({tool: 'keypoint', points, classId: activeClassId});
      }
      return;
    }

    if (activeTool === 'polyline' && activeClassId) {
      if (drawingState?.tool === 'polyline') {
        onUpdateDrawing?.({
          points: [...drawingState.points, [point.x, point.y]],
        });
      } else {
        onStartDrawing?.({
          tool: 'polyline',
          points: [[point.x, point.y]],
          classId: activeClassId,
        });
      }
      return;
    }

    if (activeTool === 'polygon' && activeClassId) {
      if (drawingState?.tool === 'polygon') {
        // Close if clicking near first point
        if (drawingState.points.length >= 3) {
          const [fx, fy] = drawingState.points[0];
          const dx = point.x - fx;
          const dy = point.y - fy;
          if (Math.sqrt(dx * dx + dy * dy) < 10 / scale) {
            const ring = drawingState.points.map(
              ([x, y]) => [x, y] as [number, number]
            );
            if (drawingState.holeTargetId) {
              const target = annotations.find(a => a.id === drawingState.holeTargetId);
              if (target?.geometryType === 'polygon') {
                const g = target.geometry as PolygonGeometry;
                onUpdatePolygon?.(target.id, {
                  exterior: g.exterior,
                  interiors: [...(g.interiors ?? []), ring],
                });
              }
            } else {
              onAddPolygon?.({exterior: ring}, drawingState.classId);
            }
            onEndDrawing?.();
            return;
          }
        }
        onUpdateDrawing?.({
          points: [...drawingState.points, [point.x, point.y]],
        });
      } else {
        // Shift+click inside an existing polygon starts a hole on that polygon.
        if (e.evt.shiftKey) {
          const hit = annotations.find(a => {
            if (a.geometryType !== 'polygon' || a.isHidden) return false;
            const g = a.geometry as PolygonGeometry;
            return pointInRing(g.exterior, point.x, point.y);
          });
          if (hit) {
            onStartDrawing?.({
              tool: 'polygon',
              points: [[point.x, point.y]],
              classId: hit.classId,
              holeTargetId: hit.id,
            });
            return;
          }
        }
        onStartDrawing?.({
          tool: 'polygon',
          points: [[point.x, point.y]],
          classId: activeClassId,
        });
      }
    }
  }

  function handleStageDblClick(e: KonvaEventObject<MouseEvent>) {
    // Middle button is pan-only: never finalize a polygon/polyline.
    if (e.evt.button === 1) return;
    // 더블클릭은 "거의 같은 위치에서 두 번 클릭"한 경우만 인정한다.
    // 서로 다른 위치를 빠르게 두 번 찍은 경우는 별개의 점 추가로 보고
    // dblclick을 무시해, 그리던 점들이 사라지지 않게 한다.
    const point = getImagePoint(e);
    const prev = prevClickPointRef.current;
    if (point && prev) {
      const dx = point.x - prev.x;
      const dy = point.y - prev.y;
      if (Math.sqrt(dx * dx + dy * dy) > 4 / scale) return;
    }

    if (activeTool === 'polygon' && drawingState?.tool === 'polygon') {
      if (drawingState.points.length >= 3) {
        const ring = drawingState.points.map(([x, y]) => [x, y] as [number, number]);
        if (drawingState.holeTargetId) {
          const target = annotations.find(a => a.id === drawingState.holeTargetId);
          if (target?.geometryType === 'polygon') {
            const g = target.geometry as PolygonGeometry;
            onUpdatePolygon?.(target.id, {
              exterior: g.exterior,
              interiors: [...(g.interiors ?? []), ring],
            });
          }
        } else {
          onAddPolygon?.({exterior: ring}, drawingState.classId);
        }
        onEndDrawing?.();
      }
      return;
    }
    if (activeTool === 'polyline' && drawingState?.tool === 'polyline') {
      // 점이 부족하면 더블클릭을 무시한다 (다각형과 동일).
      if (drawingState.points.length >= 2) {
        const points = drawingState.points.map(([x, y]) => [x, y] as [number, number]);
        onAddPolyline?.({points}, drawingState.classId);
        onEndDrawing?.();
      }
    }
  }

  // Right-click anywhere on the canvas opens a context menu. Walk up from the
  // event target to find the annotation it belongs to (if any) so the menu can
  // offer object-specific actions; vertex/keypoint handles stop propagation and
  // handle their own right-click, so they never reach here.
  function handleStageContextMenu(e: KonvaEventObject<MouseEvent>) {
    e.evt.preventDefault();
    if (isPanMode) return;
    const stage = e.target.getStage();
    const annotationId = annotationIdFromNode(e.target);
    // Cursor position in image space, so a context-menu paste can land here.
    const pointer = stage?.getPointerPosition();
    const imageX = pointer ? (pointer.x - position.x) / scale : null;
    const imageY = pointer ? (pointer.y - position.y) / scale : null;
    onContextMenu?.({x: e.evt.clientX, y: e.evt.clientY, imageX, imageY, annotationId});
  }

  const handleRectDragEnd = useCallback(
    (id: string, e: KonvaEventObject<DragEvent>) => {
      const node = e.target as Konva.Rect;
      onUpdateRectangle?.(id, {
        x: node.x(),
        y: node.y(),
        width: node.width(),
        height: node.height(),
        rotation: node.rotation(),
      });
    },
    [onUpdateRectangle]
  );

  const handleRectTransformEnd = useCallback(
    (id: string, e: KonvaEventObject<Event>) => {
      const node = e.target as Konva.Rect;
      const sx = node.scaleX();
      const sy = node.scaleY();
      const nextW = Math.max(1, node.width() * sx);
      const nextH = Math.max(1, node.height() * sy);
      node.scaleX(1);
      node.scaleY(1);
      node.width(nextW);
      node.height(nextH);
      onUpdateRectangle?.(id, {
        x: node.x(),
        y: node.y(),
        width: nextW,
        height: nextH,
        rotation: node.rotation(),
      });
    },
    [onUpdateRectangle]
  );

  const handleEllipseDragEnd = useCallback(
    (id: string, e: KonvaEventObject<DragEvent>) => {
      const node = e.target as Konva.Ellipse;
      onUpdateEllipse?.(id, {
        cx: node.x(),
        cy: node.y(),
        rx: node.radiusX(),
        ry: node.radiusY(),
        rotation: node.rotation(),
      });
    },
    [onUpdateEllipse]
  );

  const handleEllipseTransformEnd = useCallback(
    (id: string, e: KonvaEventObject<Event>) => {
      const node = e.target as Konva.Ellipse;
      const rx = Math.max(1, node.radiusX() * node.scaleX());
      const ry = Math.max(1, node.radiusY() * node.scaleY());
      node.scaleX(1);
      node.scaleY(1);
      node.radiusX(rx);
      node.radiusY(ry);
      onUpdateEllipse?.(id, {
        cx: node.x(),
        cy: node.y(),
        rx,
        ry,
        rotation: node.rotation(),
      });
    },
    [onUpdateEllipse]
  );

  // Group resize: map every selected geometry from the old group box to the new
  // one (`x0,y0` = old box origin, `nx,ny` = new origin, `sx,sy` = scale). Points
  // and keypoints translate; boxes/ellipses/polylines scale their coordinates.
  // Bitmaps are skipped — the transformer is hidden when a brush is in the group.
  const applyGroupTransform = useCallback(
    (x0: number, y0: number, nx: number, ny: number, sx: number, sy: number) => {
      const sel = new Set(selectedIds);
      const map = (px: number, py: number): [number, number] => [
        nx + (px - x0) * sx,
        ny + (py - y0) * sy,
      ];
      for (const a of annotations) {
        if (!sel.has(a.id) || a.isHidden || a.isLocked) continue;
        switch (a.geometryType) {
          case 'rectangle':
          case 'rotated_rectangle': {
            const g = a.geometry as RectangleGeometry;
            const [rx, ry] = map(g.x, g.y);
            onUpdateRectangle?.(a.id, {
              ...g,
              x: rx,
              y: ry,
              width: Math.max(1, g.width * sx),
              height: Math.max(1, g.height * sy),
            });
            break;
          }
          case 'ellipse': {
            const g = a.geometry as EllipseGeometry;
            const [cx, cy] = map(g.cx, g.cy);
            onUpdateEllipse?.(a.id, {
              ...g,
              cx,
              cy,
              rx: Math.max(1, g.rx * sx),
              ry: Math.max(1, g.ry * sy),
            });
            break;
          }
          case 'point': {
            const g = a.geometry as PointGeometry;
            const [x, y] = map(g.x, g.y);
            onUpdatePoint?.(a.id, {x, y});
            break;
          }
          case 'polygon': {
            const g = a.geometry as PolygonGeometry;
            onUpdatePolygon?.(a.id, {
              ...g,
              exterior: g.exterior.map(([x, y]) => map(x, y)),
              interiors: g.interiors?.map(ring => ring.map(([x, y]) => map(x, y))),
            });
            break;
          }
          case 'polyline': {
            const g = a.geometry as PolylineGeometry;
            onUpdatePolyline?.(a.id, {points: g.points.map(([x, y]) => map(x, y))});
            break;
          }
          case 'keypoints': {
            const g = a.geometry as KeypointsGeometry;
            onUpdateKeypoints?.(a.id, {
              ...g,
              nodes: g.nodes.map(n => {
                const [x, y] = map(n.x, n.y);
                return {...n, x, y};
              }),
            });
            break;
          }
          // bitmap: intentionally skipped (brush can't be group-resized).
        }
      }
    },
    [
      selectedIds,
      annotations,
      onUpdateRectangle,
      onUpdateEllipse,
      onUpdatePoint,
      onUpdatePolygon,
      onUpdatePolyline,
      onUpdateKeypoints,
    ]
  );

  // Point objects translate by dragging the dot itself.
  const handlePointDragEnd = useCallback(
    (id: string, e: KonvaEventObject<DragEvent>) => {
      const node = e.target as Konva.Circle;
      onUpdatePoint?.(id, {x: node.x(), y: node.y()});
    },
    [onUpdatePoint]
  );

  // Polygon/polyline bodies translate by dragging the shape: Konva moves it via
  // the node's x/y offset, which we fold back into every vertex and then reset.
  const handlePolygonDragEnd = useCallback(
    (a: EditorAnnotation, e: KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const dx = node.x();
      const dy = node.y();
      node.position({x: 0, y: 0});
      if (dx === 0 && dy === 0) return;
      const g = a.geometry as PolygonGeometry;
      onUpdatePolygon?.(a.id, {
        exterior: g.exterior.map(([x, y]) => [x + dx, y + dy] as [number, number]),
        interiors: g.interiors?.map(ring =>
          ring.map(([x, y]) => [x + dx, y + dy] as [number, number])
        ),
      });
    },
    [onUpdatePolygon]
  );

  const handlePolylineDragEnd = useCallback(
    (a: EditorAnnotation, e: KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const dx = node.x();
      const dy = node.y();
      node.position({x: 0, y: 0});
      if (dx === 0 && dy === 0) return;
      const g = a.geometry as PolylineGeometry;
      onUpdatePolyline?.(a.id, {
        points: g.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
      });
    },
    [onUpdatePolyline]
  );

  const handleBitmapDragEnd = useCallback(
    (a: EditorAnnotation, e: KonvaEventObject<DragEvent>) => {
      const node = e.target as Konva.Image;
      const g = a.geometry as BitmapGeometry;
      onUpdateBitmap?.(a.id, {...g, origin: [node.x(), node.y()]});
    },
    [onUpdateBitmap]
  );

  // Keypoints body translates by dragging a bone: fold the group's drag offset
  // into every node, then reset — the same pattern as polygon/polyline bodies.
  const handleKeypointsDragEnd = useCallback(
    (a: EditorAnnotation, e: KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const dx = node.x();
      const dy = node.y();
      node.position({x: 0, y: 0});
      if (dx === 0 && dy === 0) return;
      const g = a.geometry as KeypointsGeometry;
      onUpdateKeypoints?.(a.id, {
        ...g,
        nodes: g.nodes.map(n => ({...n, x: n.x + dx, y: n.y + dy})),
      });
    },
    [onUpdateKeypoints]
  );

  // Write back an edited vertex ring for the selected polygon/polyline. For
  // polygons, ringIndex < 0 targets the exterior ring; ringIndex >= 0 targets
  // that interior hole. Passing an empty ring drops the corresponding hole.
  const updatePolyRing = useCallback(
    (a: EditorAnnotation, ringIndex: number, points: Array<[number, number]>) => {
      if (a.geometryType === 'polygon') {
        const g = a.geometry as PolygonGeometry;
        if (ringIndex < 0) {
          onUpdatePolygon?.(a.id, {...g, exterior: points});
        } else {
          const interiors = (g.interiors ?? [])
            .map((ring, j) => (j === ringIndex ? points : ring))
            .filter(ring => ring.length > 0);
          onUpdatePolygon?.(a.id, {
            ...g,
            interiors: interiors.length > 0 ? interiors : undefined,
          });
        }
      } else if (a.geometryType === 'polyline') {
        onUpdatePolyline?.(a.id, {points});
      }
    },
    [onUpdatePolygon, onUpdatePolyline]
  );

  const handleShapeClick = useCallback(
    (id: string, e: KonvaEventObject<MouseEvent>) => {
      // Let a middle-button press bubble to the stage so it can start a pan
      // instead of selecting the shape under the cursor.
      if (e.evt.button === 1) return;
      e.cancelBubble = true;
      // Shift+click adds to the selection; Ctrl/Cmd+click toggles membership.
      onSelectAnnotation?.(
        id,
        e.evt.shiftKey ? 'add' : e.evt.ctrlKey || e.evt.metaKey ? 'toggle' : 'replace'
      );
    },
    [onSelectAnnotation]
  );

  // Walk up from a hit node to the annotation it belongs to: shapes carry the id
  // directly, while composite geometries (keypoints) carry it on their group.
  const annotationIdFromNode = useCallback(
    (node: Konva.Node | null): string | null => {
      const stage = node?.getStage() ?? null;
      let cur: Konva.Node | null = node;
      while (cur && cur !== stage) {
        const id = typeof cur.id === 'function' ? cur.id() : '';
        if (id && annotations.some(a => a.id === id)) return id;
        cur = cur.getParent();
      }
      return null;
    },
    [annotations]
  );

  // Annotation shapes are memoized into a stable element array. Drawing previews,
  // panning and brush-cursor updates re-render the component but reuse these
  // element references, so React skips reconciling the (potentially large)
  // shape subtree entirely.
  const shapeNodes = useMemo(() => {
    return annotations
      .filter(a => !a.isHidden)
      .map(a => {
        const color =
          colorMode === 'instance'
            ? instanceColor(a.id)
            : classColor(classes, a.classId);
        const fill =
          fillMode === 'outline'
            ? undefined
            : `${hex6(color)}${alphaHex(objectOpacity)}`;
        const isSelected = selectedIds.includes(a.id);
        const strokeWidth = (isSelected ? 4.5 : 2) / scale;
        // Generous click target (~16 screen px) so thin lines/outlines are easy
        // to grab regardless of zoom, without thickening the visible stroke.
        const hitStroke = Math.max(strokeWidth, 16 / scale);
        const interactive = activeTool === 'select';
        if (a.geometryType === 'rectangle' || a.geometryType === 'rotated_rectangle') {
          const g = a.geometry as RectangleGeometry;
          return (
            <Rect
              key={a.id}
              id={a.id}
              x={g.x}
              y={g.y}
              width={g.width}
              height={g.height}
              rotation={g.rotation ?? 0}
              stroke={color}
              strokeWidth={strokeWidth}
              fill={fill}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              listening={interactive}
              onMouseDown={e => handleShapeClick(a.id, e)}
              onTap={e => {
                e.cancelBubble = true;
                onSelectAnnotation?.(a.id, 'replace');
              }}
              onDragEnd={e => handleRectDragEnd(a.id, e)}
              onTransformEnd={e => handleRectTransformEnd(a.id, e)}
            />
          );
        }
        if (a.geometryType === 'ellipse') {
          const g = a.geometry as EllipseGeometry;
          return (
            <Ellipse
              key={a.id}
              id={a.id}
              x={g.cx}
              y={g.cy}
              radiusX={g.rx}
              radiusY={g.ry}
              rotation={g.rotation ?? 0}
              stroke={color}
              strokeWidth={strokeWidth}
              fill={fill}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              listening={interactive}
              onMouseDown={e => handleShapeClick(a.id, e)}
              onTap={e => {
                e.cancelBubble = true;
                onSelectAnnotation?.(a.id, 'replace');
              }}
              onDragEnd={e => handleEllipseDragEnd(a.id, e)}
              onTransformEnd={e => handleEllipseTransformEnd(a.id, e)}
            />
          );
        }
        if (a.geometryType === 'polygon') {
          const g = a.geometry as PolygonGeometry;
          const hasHoles = (g.interiors?.length ?? 0) > 0;
          if (!hasHoles) {
            const flat = g.exterior.flat();
            return (
              <Line
                key={a.id}
                id={a.id}
                points={flat}
                stroke={color}
                strokeWidth={strokeWidth}
                hitStrokeWidth={hitStroke}
                closed
                fill={fill}
                perfectDrawEnabled={false}
                shadowForStrokeEnabled={false}
                listening={interactive}
                draggable={interactive && !a.isLocked && selectedIds.length <= 1}
                onMouseDown={e => handleShapeClick(a.id, e)}
                onDragStart={() => setDraggingBodyId(a.id)}
                onDragEnd={e => {
                  setDraggingBodyId(null);
                  handlePolygonDragEnd(a, e);
                }}
              />
            );
          }
          return (
            <Shape
              key={a.id}
              id={a.id}
              stroke={color}
              strokeWidth={strokeWidth}
              hitStrokeWidth={hitStroke}
              fill={fill}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              listening={interactive}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              onDragStart={() => setDraggingBodyId(a.id)}
              onDragEnd={e => {
                setDraggingBodyId(null);
                handlePolygonDragEnd(a, e);
              }}
              sceneFunc={(ctx, shape) => {
                ctx.beginPath();
                g.exterior.forEach(([x, y], i) =>
                  i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
                );
                ctx.closePath();
                g.interiors?.forEach(ring => {
                  ring.forEach(([x, y], i) =>
                    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
                  );
                  ctx.closePath();
                });
                const fillStyle = shape.fill();
                if (fillStyle) {
                  const native = ctx._context;
                  native.save();
                  native.fillStyle = fillStyle as string;
                  native.fill('evenodd');
                  native.restore();
                }
                ctx.strokeShape(shape);
              }}
              onMouseDown={e => handleShapeClick(a.id, e)}
            />
          );
        }
        if (a.geometryType === 'polyline') {
          const g = a.geometry as PolylineGeometry;
          const flat = g.points.flat();
          return (
            <Line
              key={a.id}
              id={a.id}
              points={flat}
              stroke={color}
              strokeWidth={strokeWidth}
              hitStrokeWidth={hitStroke}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              listening={interactive}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              onMouseDown={e => handleShapeClick(a.id, e)}
              onDragStart={() => setDraggingBodyId(a.id)}
              onDragEnd={e => {
                setDraggingBodyId(null);
                handlePolylineDragEnd(a, e);
              }}
            />
          );
        }
        if (a.geometryType === 'point') {
          const g = a.geometry as PointGeometry;
          return (
            <Circle
              key={a.id}
              id={a.id}
              x={g.x}
              y={g.y}
              radius={6 / scale}
              stroke={color}
              strokeWidth={strokeWidth}
              fill={fillMode === 'outline' ? undefined : `${hex6(color)}cc`}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              listening={interactive}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              onMouseDown={e => handleShapeClick(a.id, e)}
              onDragEnd={e => handlePointDragEnd(a.id, e)}
            />
          );
        }
        if (a.geometryType === 'keypoints') {
          const g = a.geometry as KeypointsGeometry;
          // Preset-defined sizes are absolute image px (scale with zoom); free-
          // placed / legacy keypoints keep the screen-constant defaults.
          const kpRadius =
            typeof g.pointSize === 'number' ? g.pointSize / 2 : 4 / scale;
          const boneWidth = typeof g.lineWidth === 'number' ? g.lineWidth : strokeWidth;
          return (
            <Group
              key={a.id}
              id={a.id}
              listening={interactive}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              onMouseDown={e => handleShapeClick(a.id, e)}
              onDragStart={() => setDraggingBodyId(a.id)}
              onDragEnd={e => {
                setDraggingBodyId(null);
                handleKeypointsDragEnd(a, e);
              }}
            >
              {(g.edges ?? []).map(([i, j], k) => {
                const n1 = g.nodes[i];
                const n2 = g.nodes[j];
                if (!n1 || !n2) return null;
                // A bone touching an absent joint renders as a faint ghost.
                const ghost = nodeVisibility(n1) === 0 || nodeVisibility(n2) === 0;
                return (
                  <Line
                    key={`e${k}`}
                    points={[n1.x, n1.y, n2.x, n2.y]}
                    stroke={color}
                    strokeWidth={boneWidth}
                    dash={ghost ? [4 / scale, 3 / scale] : undefined}
                    opacity={ghost ? 0.2 : 1}
                    // Widen the hit area so thin bones are easy to grab-drag.
                    hitStrokeWidth={Math.max(boneWidth, 12 / scale)}
                    perfectDrawEnabled={false}
                    shadowForStrokeEnabled={false}
                  />
                );
              })}
              {g.nodes.map((n, k) => {
                // visible: solid; occluded: hollow dim; absent: dashed ghost.
                const v = nodeVisibility(n);
                return (
                  <Circle
                    key={`n${k}`}
                    x={n.x}
                    y={n.y}
                    radius={kpRadius}
                    stroke={color}
                    strokeWidth={strokeWidth}
                    fill={v === 2 ? color : '#00000000'}
                    dash={v === 0 ? [4 / scale, 3 / scale] : undefined}
                    opacity={v === 2 ? 1 : v === 1 ? 0.4 : 0.22}
                    perfectDrawEnabled={false}
                    shadowForStrokeEnabled={false}
                  />
                );
              })}
            </Group>
          );
        }
        if (a.geometryType === 'bitmap') {
          const g = a.geometry as BitmapGeometry;
          const canvas = bitmapCanvases.get(a.id);
          if (!canvas) return null;
          return (
            <KonvaImage
              key={a.id}
              id={a.id}
              image={canvas}
              x={g.origin[0]}
              y={g.origin[1]}
              width={g.width}
              height={g.height}
              opacity={Math.max(0.15, Math.min(1, objectOpacity * 2))}
              listening={interactive}
              draggable={interactive && !a.isLocked && selectedIds.length <= 1}
              onMouseDown={e => handleShapeClick(a.id, e)}
              onDragEnd={e => handleBitmapDragEnd(a, e)}
            />
          );
        }
        return null;
      });
  }, [
    annotations,
    classes,
    selectedIds,
    scale,
    activeTool,
    bitmapCanvases,
    objectOpacity,
    fillMode,
    colorMode,
    handleShapeClick,
    handleRectDragEnd,
    handleRectTransformEnd,
    handleEllipseDragEnd,
    handleEllipseTransformEnd,
    handlePointDragEnd,
    handlePolygonDragEnd,
    handlePolylineDragEnd,
    handleBitmapDragEnd,
    handleKeypointsDragEnd,
    onSelectAnnotation,
  ]);

  // Optional class-name labels anchored to each visible annotation. Kept in a
  // separate memo from shapeNodes so toggling labels doesn't rebuild shapes.
  const labelNodes = useMemo(() => {
    if (!showLabels) return null;
    return annotations
      .filter(a => !a.isHidden)
      .map(a => {
        const anchor = annotationAnchor(a);
        if (!anchor) return null;
        const cls = classes.find(c => c.id === a.classId);
        const text = cls?.name ?? a.geometryType;
        const color =
          colorMode === 'instance' ? instanceColor(a.id) : (cls?.color ?? '#22c55e');
        return (
          <KonvaLabel key={`label_${a.id}`} x={anchor.x} y={anchor.y} listening={false}>
            <KonvaTag fill={color} opacity={0.85} cornerRadius={2 / scale} />
            <KonvaText
              text={text}
              fontSize={12 / scale}
              padding={3 / scale}
              fill="#ffffff"
            />
          </KonvaLabel>
        );
      });
  }, [showLabels, annotations, classes, colorMode, scale]);

  // Vertex-edit handles for a single selected polygon/polyline: draggable dots
  // to move vertices, faint midpoint dots to insert, alt/right-click to delete.
  const vertexNodes = useMemo(() => {
    if (activeTool !== 'select' || selectedIds.length !== 1) return null;
    const a = annotations.find(x => x.id === selectedIds[0]);
    if (!a || a.isHidden || a.isLocked) return null;
    // Whole-body drag in progress — hide handles so they don't lag behind.
    if (draggingBodyId === a.id) return null;

    // Keypoints: drag individual nodes; ctrl/right-click toggles visibility.
    if (a.geometryType === 'keypoints') {
      const g = a.geometry as KeypointsGeometry;
      // Cover the whole rendered joint so the entire visible point is grabbable
      // (preset point sizes can be far larger than the default handle), with a
      // grabbable floor for tiny/free-placed points.
      const pointR = typeof g.pointSize === 'number' ? g.pointSize / 2 : 4 / scale;
      const r = Math.max(5 / scale, pointR);
      const setNode = (i: number, patch: Partial<KeypointNode>) =>
        onUpdateKeypoints?.(a.id, {
          ...g,
          nodes: g.nodes.map((n, j) => (j === i ? {...n, ...patch} : n)),
        });
      return g.nodes.map((n, i) => {
        // Handle style by state; ctrl/right-click cycles visible→occluded→absent.
        const v = nodeVisibility(n);
        return (
          <Group key={`kp_${i}`}>
            <Circle
              x={n.x}
              y={n.y}
              radius={r}
              fill={v === 2 ? '#3b82f6' : '#00000000'}
              stroke={v === 0 ? '#9ca3af' : '#ffffff'}
              strokeWidth={1.5 / scale}
              dash={v === 0 ? [4 / scale, 3 / scale] : undefined}
              opacity={v === 2 ? 1 : v === 1 ? 0.5 : 0.35}
              draggable
              onMouseDown={e => {
                // Let the middle button bubble to the stage so it can start a pan.
                if (e.evt.button !== 1) e.cancelBubble = true;
              }}
              onDragMove={e => setNode(i, {x: e.target.x(), y: e.target.y()})}
              onClick={e => {
                if (e.evt.button === 1) return;
                if (e.evt.ctrlKey || e.evt.metaKey) {
                  e.cancelBubble = true;
                  setNode(i, {visibility: cycleVisibility(v)});
                }
              }}
              onContextMenu={e => {
                e.evt.preventDefault();
                e.cancelBubble = true;
                setNode(i, {visibility: cycleVisibility(v)});
              }}
            />
            {n.name ? (
              <KonvaLabel x={n.x + r + 3 / scale} y={n.y - 7 / scale} listening={false}>
                <KonvaTag
                  fill="#000000"
                  opacity={0.55}
                  cornerRadius={3 / scale}
                  perfectDrawEnabled={false}
                />
                <KonvaText
                  text={n.name}
                  fontSize={11 / scale}
                  fill="#ffffff"
                  padding={2.5 / scale}
                  listening={false}
                  perfectDrawEnabled={false}
                />
              </KonvaLabel>
            ) : null}
          </Group>
        );
      });
    }

    if (a.geometryType !== 'polygon' && a.geometryType !== 'polyline') return null;
    const isClosed = a.geometryType === 'polygon';
    const minCount = isClosed ? 3 : 2;
    const r = 5 / scale;

    // Rings that get vertex handles: the exterior (blue) plus, for polygons,
    // each interior hole ring (amber) so holes are editable too.
    const rings: Array<{
      ringIndex: number;
      pts: Array<[number, number]>;
      color: string;
    }> = [];
    if (a.geometryType === 'polygon') {
      const g = a.geometry as PolygonGeometry;
      rings.push({ringIndex: -1, pts: g.exterior, color: '#3b82f6'});
      (g.interiors ?? []).forEach((ring, j) =>
        rings.push({ringIndex: j, pts: ring, color: '#f59e0b'})
      );
    } else {
      rings.push({
        ringIndex: -1,
        pts: (a.geometry as PolylineGeometry).points,
        color: '#3b82f6',
      });
    }

    // Delete a vertex. An interior ring that would drop below the minimum
    // collapses the whole hole; the exterior ring is never removed.
    const removeVertex = (
      ringIndex: number,
      pts: Array<[number, number]>,
      i: number
    ) => {
      if (pts.length <= minCount) {
        if (ringIndex >= 0) updatePolyRing(a, ringIndex, []);
        return;
      }
      updatePolyRing(
        a,
        ringIndex,
        pts.filter((_, j) => j !== i)
      );
    };

    // Cull handles to the visible viewport (with a generous margin so a handle
    // being dragged near the edge isn't unmounted mid-drag). Off-screen handles
    // are pure cost: they can't be seen or grabbed, yet each one is a Konva node
    // redrawn on every layer draw.
    const viewW = stageSize.width / scale;
    const viewH = stageSize.height / scale;
    const marginX = viewW * 0.25;
    const marginY = viewH * 0.25;
    const viewMinX = -position.x / scale - marginX;
    const viewMinY = -position.y / scale - marginY;
    const viewMaxX = viewMinX + viewW + marginX * 2;
    const viewMaxY = viewMinY + viewH + marginY * 2;
    const inView = (x: number, y: number) =>
      x >= viewMinX && x <= viewMaxX && y >= viewMinY && y <= viewMaxY;

    // Thin each ring down to the vertices that are actually distinguishable at
    // this zoom: walk it in order and keep a vertex only once it clears
    // MIN_VERTEX_GAP_SCREEN_PX from the last one kept. Indices are carried
    // through so drag/remove still address the true position in the ring.
    const gapSq = (MIN_VERTEX_GAP_SCREEN_PX / scale) ** 2;
    const ringHandles = rings.map(ring => {
      const kept: number[] = [];
      let last: [number, number] | null = null;
      ring.pts.forEach((p, i) => {
        if (!inView(p[0], p[1])) return;
        if (last && (p[0] - last[0]) ** 2 + (p[1] - last[1]) ** 2 < gapSq) return;
        kept.push(i);
        last = p;
      });
      // A closed ring wraps, so the last kept vertex can land back on top of the
      // first one; drop it rather than draw the pair overlapping.
      if (isClosed && kept.length > 2 && last) {
        const first = ring.pts[kept[0]];
        const prev = ring.pts[kept[kept.length - 1]];
        if ((first[0] - prev[0]) ** 2 + (first[1] - prev[1]) ** 2 < gapSq) kept.pop();
      }
      return {...ring, kept};
    });

    const visibleVertexCount = ringHandles.reduce((sum, r) => sum + r.kept.length, 0);

    // Too many vertices on screen for interactive handles: draw every visible
    // vertex as one flat dot pass (a single Konva node per ring, no listeners).
    if (visibleVertexCount > MAX_VERTEX_HANDLES) {
      const dotR = 3 / scale;
      return rings.map(({ringIndex, pts, color}) => (
        <Shape
          key={`vtxdots_${ringIndex}`}
          listening={false}
          fill={color}
          perfectDrawEnabled={false}
          shadowForStrokeEnabled={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath();
            for (const [x, y] of pts) {
              if (!inView(x, y)) continue;
              ctx.moveTo(x + dotR, y);
              ctx.arc(x, y, dotR, 0, Math.PI * 2);
            }
            ctx.fillStrokeShape(shape);
          }}
        />
      ));
    }

    const minEdgeSq = (MIN_MID_EDGE_SCREEN_PX / scale) ** 2;

    return ringHandles.flatMap(({ringIndex, pts, color, kept}) => {
      if (pts.length === 0) return [];
      const removable = pts.length > minCount || ringIndex >= 0;

      const midHandles = (isClosed ? pts : pts.slice(0, -1)).flatMap((_, i) => {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        // Only offer "insert a point here" once the edge is wide enough that the
        // midpoint handle clears the vertex handles at either end.
        if ((x2 - x1) ** 2 + (y2 - y1) ** 2 < minEdgeSq) return [];
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        if (!inView(mx, my)) return [];
        return (
          <Circle
            key={`mid_${ringIndex}_${i}`}
            x={mx}
            y={my}
            radius={r * 0.7}
            fill="#ffffff"
            stroke={color}
            strokeWidth={1 / scale}
            opacity={0.55}
            onMouseEnter={() => setHoverHandle({kind: 'mid', removable: false})}
            onMouseLeave={() => setHoverHandle(null)}
            onMouseDown={e => {
              // Let the middle button bubble to the stage so it can start a pan.
              if (e.evt.button !== 1) e.cancelBubble = true;
            }}
            onClick={e => {
              if (e.evt.button === 1) return;
              e.cancelBubble = true;
              const next = [...pts];
              next.splice(i + 1, 0, [mx, my]);
              updatePolyRing(a, ringIndex, next);
            }}
          />
        );
      });

      const vertexHandles = kept.flatMap(i => {
        const [x, y] = pts[i];
        return (
          <Circle
            key={`vtx_${ringIndex}_${i}`}
            x={x}
            y={y}
            radius={r}
            fill={color}
            stroke="#ffffff"
            strokeWidth={1.5 / scale}
            draggable
            onMouseEnter={() => setHoverHandle({kind: 'vertex', removable})}
            onMouseLeave={() => setHoverHandle(null)}
            onMouseDown={e => {
              // Let the middle button bubble to the stage so it can start a pan.
              if (e.evt.button !== 1) e.cancelBubble = true;
            }}
            onDragMove={e => {
              const next = [...pts];
              next[i] = [e.target.x(), e.target.y()];
              updatePolyRing(a, ringIndex, next);
            }}
            onClick={e => {
              if (e.evt.button === 1) return;
              // Ctrl/Cmd-click (or Alt-click) removes the vertex.
              if (e.evt.ctrlKey || e.evt.metaKey || e.evt.altKey) {
                e.cancelBubble = true;
                removeVertex(ringIndex, pts, i);
              }
            }}
            onContextMenu={e => {
              e.evt.preventDefault();
              e.cancelBubble = true;
              removeVertex(ringIndex, pts, i);
            }}
          />
        );
      });

      return [...midHandles, ...vertexHandles];
    });
  }, [
    activeTool,
    selectedIds,
    annotations,
    scale,
    position.x,
    position.y,
    stageSize.width,
    stageSize.height,
    updatePolyRing,
    onUpdateKeypoints,
    draggingBodyId,
  ]);

  // A dashed frame hugging the selected object — a strong, uniform "this is
  // selected" cue that reads even for points/polylines/masks that have no
  // resize transformer of their own. Only shown for a single selection; with
  // 2+ objects the group's overall box (multiSelectBox) is the sole cue, so
  // per-object frames are suppressed to avoid a cluttered double outline.
  // The "glow" is a wider dark under-stroke, not a canvas shadow: shadowBlur
  // forces an expensive blur pass on every layer redraw while selected.
  const selectionHighlights = useMemo(() => {
    if (activeTool !== 'select' || selectedIds.length !== 1) return null;
    const sel = new Set(selectedIds);
    return annotations
      .filter(a => sel.has(a.id) && !a.isHidden)
      .map(a => {
        const b = annotationBounds(a);
        if (!b) return null;
        const pad = 3 / scale;
        const x = b.minX - pad;
        const y = b.minY - pad;
        const w = b.maxX - b.minX + pad * 2;
        const h = b.maxY - b.minY + pad * 2;
        return (
          <Group key={`sel_${a.id}`} listening={false}>
            <Rect
              x={x}
              y={y}
              width={w}
              height={h}
              stroke="#1d4ed8"
              strokeWidth={4 / scale}
              opacity={0.45}
              fill={undefined}
              listening={false}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
            />
            <Rect
              x={x}
              y={y}
              width={w}
              height={h}
              stroke="#60a5fa"
              strokeWidth={2 / scale}
              dash={[6 / scale, 3 / scale]}
              fill={undefined}
              listening={false}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
            />
          </Group>
        );
      });
  }, [activeTool, selectedIds, annotations, scale]);

  // A dashed bounding box that carries the 8 resize anchors. It renders for any
  // multi-selection (2+) and also for a single polygon/polyline/keypoints, none
  // of which have a native transformer. It doubles as the group-move handle:
  // dragging it translates the selection. Its interior is not a hit target, so
  // clicking a shape inside still reselects just it.
  const multiSelectBox = useMemo(() => {
    if (activeTool !== 'select' || selectedIds.length === 0) return null;
    if (selectedIds.length === 1) {
      const a = annotations.find(x => x.id === selectedIds[0]);
      // A locked object can't be resized, so it gets no proxy box / anchors.
      if (!a || a.isLocked || a.isHidden) return null;
      if (!PROXY_TRANSFORM_GEOMS.has(a.geometryType)) return null;
    }
    const sel = new Set(selectedIds);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const a of annotations) {
      if (!sel.has(a.id)) continue;
      const b = annotationBounds(a);
      if (!b) continue;
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    if (!Number.isFinite(minX)) return null;
    const pad = 4 / scale;
    const x = minX - pad;
    const y = minY - pad;
    return (
      <Rect
        id={GROUP_TRANSFORM_ID}
        x={x}
        y={y}
        width={maxX - minX + pad * 2}
        height={maxY - minY + pad * 2}
        stroke="#60a5fa"
        strokeWidth={1.5 / scale}
        dash={[6 / scale, 4 / scale]}
        fill={undefined}
        hitStrokeWidth={12 / scale}
        draggable
        perfectDrawEnabled={false}
        shadowForStrokeEnabled={false}
        onMouseDown={e => {
          // Let the middle button bubble to the stage so it can start a pan.
          if (e.evt.button === 1) return;
          e.cancelBubble = true;
          // This box is drawn on top of the selection and its border band is
          // ~12 screen px wide, so it lies right over the outlines of the very
          // objects it wraps. Swallowing every press there made Shift/Ctrl+click
          // on a selected object do nothing — the press never reached the shape.
          // A modifier press is a selection edit, never a drag of the group, so
          // hand it to whatever object is under the cursor instead.
          if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) return;
          const stage = e.target.getStage();
          const pointer = stage?.getPointerPosition();
          if (!stage || !pointer) return;
          // Konva already started a pending drag on this box; drop it so a
          // jittery modifier click can't shove the whole selection.
          e.target.stopDrag();
          const hit = stage
            .getAllIntersections(pointer)
            .map(n => annotationIdFromNode(n))
            .find((id): id is string => !!id);
          if (hit) handleShapeClick(hit, e);
        }}
        onDragStart={e => {
          bboxDragLastRef.current = {x: e.target.x(), y: e.target.y()};
        }}
        onDragMove={e => {
          const dx = e.target.x() - bboxDragLastRef.current.x;
          const dy = e.target.y() - bboxDragLastRef.current.y;
          if (dx === 0 && dy === 0) return;
          bboxDragLastRef.current = {x: e.target.x(), y: e.target.y()};
          onMoveSelection?.(dx, dy);
        }}
        // The 8 resize anchors scale the whole selection: capture the box origin
        // on start, then map every selected geometry to the new box on end.
        onTransformStart={e => {
          groupBoxStartRef.current = {x: e.target.x(), y: e.target.y()};
        }}
        onTransformEnd={e => {
          const node = e.target as Konva.Rect;
          const sx = node.scaleX();
          const sy = node.scaleY();
          const {x: x0, y: y0} = groupBoxStartRef.current;
          const nx = node.x();
          const ny = node.y();
          node.scaleX(1);
          node.scaleY(1);
          applyGroupTransform(x0, y0, nx, ny, sx, sy);
        }}
      />
    );
  }, [
    activeTool,
    selectedIds,
    annotations,
    scale,
    onMoveSelection,
    applyGroupTransform,
    annotationIdFromNode,
    handleShapeClick,
  ]);

  // A polygon/polyline edit handle under the cursor wins over the generic
  // shape-hover cursor, using the closest native system cursor: 'copy' (arrow +
  // plus) to add at a midpoint, 'pointer' to drag a vertex, 'pointer' to remove
  // one while Ctrl/Cmd is held, or 'not-allowed' when the ring is at its minimum.
  const handleCursor =
    !isPanMode && !isBrushTool && hoverHandle
      ? hoverHandle.kind === 'mid'
        ? 'copy'
        : ctrlDown
          ? hoverHandle.removable
            ? 'pointer'
            : 'not-allowed'
          : 'pointer'
      : null;

  const cursorStyle =
    handleCursor ??
    // A middle-button pan can run under any tool, so grabbing takes priority.
    (isStageDragging && !isPanMode
      ? 'grabbing'
      : isPanMode
        ? isStageDragging
          ? 'grabbing'
          : 'grab'
        : isBrushTool
          ? 'none'
          : activeTool === 'select'
            ? isOverShape
              ? 'move'
              : 'default'
            : 'crosshair');

  // Rotation only makes sense for a single ellipse or rotated rectangle, whose
  // geometry stores an angle. Plain rectangles are axis-aligned; the proxy box
  // (single polygon/polyline/keypoints) and group resize (2+ objects) are
  // scale/translate only — applyGroupTransform ignores any rotation.
  const singleGeometryType =
    selectedIds.length === 1
      ? annotations.find(a => a.id === selectedIds[0])?.geometryType
      : undefined;
  const transformerRotateEnabled =
    singleGeometryType === 'ellipse' || singleGeometryType === 'rotated_rectangle';

  return (
    <Stage
      ref={stageRef}
      width={stageSize.width}
      height={stageSize.height}
      x={position.x}
      y={position.y}
      scaleX={scale}
      scaleY={scale}
      draggable={isPanMode}
      // 도형 · 꼭짓점 · 선택 박스의 드래그는 여기까지 올라온다. 드래그 중 매 프레임
      // 바뀌는 위치를 기록하지 않고, 마우스를 뗀 최종 위치만 undo 한 단계로 남긴다.
      // 노드의 onDragEnd 가 먼저 불리므로 거기서 고친 상태도 같은 단계에 들어간다.
      onDragStart={() => {
        setIsStageDragging(true);
        beginEditGesture();
      }}
      onDragEnd={e => {
        setIsStageDragging(false);
        endEditGesture();
        if (e.target === e.target.getStage()) {
          onPositionChange?.({x: e.target.x(), y: e.target.y()});
        }
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onClick={handleStageClick}
      onDblClick={handleStageDblClick}
      onContextMenu={handleStageContextMenu}
      style={{background: '#1e293b', cursor: cursorStyle}}
    >
      <Layer ref={mediaLayerRef} listening={false}>
        {image && (
          <KonvaImage
            image={image}
            width={imageSize.width || image.naturalWidth}
            height={imageSize.height || image.naturalHeight}
          />
        )}
        {videoElement && (
          <KonvaImage
            image={videoElement}
            width={imageSize.width || videoElement.videoWidth}
            height={imageSize.height || videoElement.videoHeight}
          />
        )}
      </Layer>

      <Layer ref={layerRef}>
        {shapeNodes}
        {selectionHighlights}
        {labelNodes}
        {multiSelectBox}
        <Transformer
          ref={transformerRef}
          rotateEnabled={transformerRotateEnabled}
          flipEnabled={false}
          ignoreStroke
          boundBoxFunc={(_old, next) => {
            if (next.width < 5 || next.height < 5) return _old;
            return next;
          }}
        />
        {/* Vertex/joint handles render last so they sit above the resize box and
            transformer anchors — editing a point always wins over a whole-shape
            move, even when a vertex lies on the bounding box edge. */}
        {vertexNodes}
        {marquee && (marquee.w > 0 || marquee.h > 0) && (
          <Rect
            x={marquee.x}
            y={marquee.y}
            width={marquee.w}
            height={marquee.h}
            stroke="#60a5fa"
            strokeWidth={1 / scale}
            dash={[4 / scale, 4 / scale]}
            fill="#60a5fa22"
            listening={false}
            perfectDrawEnabled={false}
          />
        )}
      </Layer>

      <Layer listening={false} ref={previewLayerRef}>
        {(drawingState?.tool === 'rectangle' ||
          drawingState?.tool === 'rotated-rectangle') &&
          drawingState.points.length === 2 &&
          (() => {
            const b = shapeBox(
              drawingState.points[0],
              {x: drawingState.points[1][0], y: drawingState.points[1][1]},
              drawModRef.current.square,
              drawModRef.current.fromCenter
            );
            return (
              <Rect
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                stroke={classColor(classes, drawingState.classId)}
                strokeWidth={2 / scale}
                dash={[4 / scale, 4 / scale]}
                perfectDrawEnabled={false}
                shadowForStrokeEnabled={false}
              />
            );
          })()}
        {drawingState?.tool === 'ellipse' &&
          drawingState.points.length === 2 &&
          (() => {
            const b = shapeBox(
              drawingState.points[0],
              {x: drawingState.points[1][0], y: drawingState.points[1][1]},
              drawModRef.current.square,
              drawModRef.current.fromCenter
            );
            return (
              <Ellipse
                x={b.x + b.w / 2}
                y={b.y + b.h / 2}
                radiusX={b.w / 2}
                radiusY={b.h / 2}
                stroke={classColor(classes, drawingState.classId)}
                strokeWidth={2 / scale}
                dash={[4 / scale, 4 / scale]}
                perfectDrawEnabled={false}
                shadowForStrokeEnabled={false}
              />
            );
          })()}
        {drawingState?.tool === 'polygon' && drawingState.points.length > 0 && (
          <>
            <Line
              points={drawingState.points.flat()}
              stroke={classColor(classes, drawingState.classId)}
              strokeWidth={2 / scale}
            />
            {drawingState.points.map(([px, py], i) => (
              <Circle
                key={i}
                x={px}
                y={py}
                radius={4 / scale}
                fill={classColor(classes, drawingState.classId)}
              />
            ))}
          </>
        )}
        {drawingState?.tool === 'polyline' && drawingState.points.length > 0 && (
          <>
            <Line
              points={drawingState.points.flat()}
              stroke={classColor(classes, drawingState.classId)}
              strokeWidth={2 / scale}
            />
            {drawingState.points.map(([px, py], i) => (
              <Circle
                key={i}
                x={px}
                y={py}
                radius={4 / scale}
                fill={classColor(classes, drawingState.classId)}
              />
            ))}
          </>
        )}
        {drawingState?.tool === 'keypoint' && drawingState.points.length > 0 && (
          <>
            {drawingState.points.map(([px, py], i) => (
              <Circle
                key={i}
                x={px}
                y={py}
                radius={4 / scale}
                fill={classColor(classes, drawingState.classId)}
              />
            ))}
            <KonvaText
              x={drawingState.points[drawingState.points.length - 1][0] + 8 / scale}
              y={drawingState.points[drawingState.points.length - 1][1]}
              text={
                classSkeleton(classes, drawingState.classId)?.nodes[
                  drawingState.points.length
                ] ?? ''
              }
              fontSize={12 / scale}
              fill={classColor(classes, drawingState.classId)}
            />
          </>
        )}
        {strokePreviewCanvas && (
          <KonvaImage
            image={strokePreviewCanvas}
            x={0}
            y={0}
            width={strokePreviewCanvas.width}
            height={strokePreviewCanvas.height}
            listening={false}
          />
        )}
        {isBrushTool && (
          /* Dark halo under a light dashed ring keeps the brush/eraser cursor
             visible on any background (light or dark); a center dot marks the
             exact paint point. The group is positioned imperatively in
             handleMouseMove (no per-event re-render). */
          <Group
            ref={brushCursorRef}
            listening={false}
            visible={brushCursorPosRef.current != null}
            x={brushCursorPosRef.current?.x ?? 0}
            y={brushCursorPosRef.current?.y ?? 0}
          >
            <Circle
              radius={brushSize / 2}
              stroke="#000000"
              strokeWidth={3 / scale}
              opacity={0.6}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
            />
            <Circle
              radius={brushSize / 2}
              stroke={activeTool === 'eraser' ? '#f87171' : '#ffffff'}
              strokeWidth={1.5 / scale}
              dash={[4 / scale, 3 / scale]}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
            />
            <Circle
              radius={1.5 / scale}
              fill={activeTool === 'eraser' ? '#f87171' : '#ffffff'}
              stroke="#000000"
              strokeWidth={0.75 / scale}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
            />
          </Group>
        )}
      </Layer>

      {showGrid && imageSize.width > 0 && imageSize.height > 0 && (
        <Layer listening={false}>
          {Array.from({length: Math.floor(imageSize.width / gridSize) + 1}, (_, i) => (
            <Line
              key={`vx-${i}`}
              points={[i * gridSize, 0, i * gridSize, imageSize.height]}
              stroke="#94a3b888"
              strokeWidth={1 / scale}
            />
          ))}
          {Array.from({length: Math.floor(imageSize.height / gridSize) + 1}, (_, i) => (
            <Line
              key={`hz-${i}`}
              points={[0, i * gridSize, imageSize.width, i * gridSize]}
              stroke="#94a3b888"
              strokeWidth={1 / scale}
            />
          ))}
        </Layer>
      )}
    </Stage>
  );
}

export default memo(CanvasViewport);
