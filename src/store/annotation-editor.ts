import {temporal} from 'zundo';
import {create} from 'zustand';

import {interpolateGeometry, type Keyframe} from '@/lib/interpolation';
import type {
  Annotation,
  AnnotationGeometry,
  BitmapGeometry,
  EllipseGeometry,
  GeometryType,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
} from '@/types/dataset';

export type EditorTool =
  | 'select'
  | 'pan'
  | 'rectangle'
  | 'rotated-rectangle'
  | 'ellipse'
  | 'polygon'
  | 'polyline'
  | 'point'
  | 'keypoint'
  | 'brush'
  | 'eraser'
  | 'comment';

/** How a click updates the selection: replace it, add to it (Shift), or
 *  toggle membership (Ctrl/Cmd). */
export type SelectMode = 'replace' | 'add' | 'toggle';

/** How closed shapes are painted: translucent fill vs. outline only. */
export type FillMode = 'fill' | 'outline';
/** Source of object colors: per-class color vs. per-instance hashed hue. */
export type ColorMode = 'class' | 'instance';

/** User display preferences — persisted to localStorage, not undo-tracked. */
export interface DisplaySettings {
  objectOpacity: number;
  showLabels: boolean;
  showComments: boolean;
  /** Pixel rulers along the top (X) and left (Y) edges of the canvas. */
  showRuler: boolean;
  /** Dashed X/Y guide lines that follow the cursor for precise positioning. */
  showCrosshair: boolean;
  fillMode: FillMode;
  colorMode: ColorMode;
}

/**
 * Product defaults for the display menu. Stored values fall back to these.
 */
export const DISPLAY_DEFAULTS: DisplaySettings = {
  // 같은 저장 키를 함께 쓰는 3D 편집기와 기본값을 맞춘다.
  objectOpacity: 0.1,
  showLabels: true,
  showComments: true,
  showRuler: false,
  showCrosshair: false,
  fillMode: 'fill',
  colorMode: 'class',
};

const DISPLAY_STORAGE_KEY = 'cvp.annotate.display';

function loadDisplaySettings(): DisplaySettings {
  if (typeof localStorage === 'undefined') return {...DISPLAY_DEFAULTS};
  try {
    const raw = localStorage.getItem(DISPLAY_STORAGE_KEY);
    if (!raw) return {...DISPLAY_DEFAULTS};
    const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
    return {
      objectOpacity:
        typeof parsed.objectOpacity === 'number'
          ? Math.max(0, Math.min(1, parsed.objectOpacity))
          : DISPLAY_DEFAULTS.objectOpacity,
      showLabels:
        typeof parsed.showLabels === 'boolean'
          ? parsed.showLabels
          : DISPLAY_DEFAULTS.showLabels,
      showComments:
        typeof parsed.showComments === 'boolean'
          ? parsed.showComments
          : DISPLAY_DEFAULTS.showComments,
      showRuler:
        typeof parsed.showRuler === 'boolean'
          ? parsed.showRuler
          : DISPLAY_DEFAULTS.showRuler,
      showCrosshair:
        typeof parsed.showCrosshair === 'boolean'
          ? parsed.showCrosshair
          : DISPLAY_DEFAULTS.showCrosshair,
      fillMode: parsed.fillMode === 'outline' ? 'outline' : 'fill',
      colorMode: parsed.colorMode === 'instance' ? 'instance' : 'class',
    };
  } catch {
    return {...DISPLAY_DEFAULTS};
  }
}

/** 저장된 표시 설정을 객체로 읽는다. 없거나 망가졌으면 빈 객체다. */
function readStoredDisplay(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(DISPLAY_STORAGE_KEY) ?? '{}'
    );
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * 표시 설정을 저장한다. 같은 키를 2D · 3D 편집기가 함께 쓰므로 저장된 값을 읽어 자기 필드만 덮어쓴다.
 * 한쪽 편집기가 저장할 때 다른 쪽에만 있는 설정을 지우지 않는다.
 */
function persistDisplaySettings(s: DisplaySettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      DISPLAY_STORAGE_KEY,
      JSON.stringify({...readStoredDisplay(), ...s})
    );
  } catch {
    // ignore quota / private-mode write errors
  }
}

function pickDisplay(s: DisplaySettings): DisplaySettings {
  return {
    objectOpacity: s.objectOpacity,
    showLabels: s.showLabels,
    showComments: s.showComments,
    showRuler: s.showRuler,
    showCrosshair: s.showCrosshair,
    fillMode: s.fillMode,
    colorMode: s.colorMode,
  };
}

export interface EditorAnnotation {
  id: string;
  serverId: string | null;
  classId: string;
  geometryType: GeometryType;
  geometry: AnnotationGeometry;
  isLocked: boolean;
  isHidden: boolean;
  frameIndex?: number | null;
  trackId?: string | null;
}

/**
 * 새 어노테이션 1건의 입력. 서버가 정하는 값(id/serverId)은 받지 않고, 나머지는
 * 기본값이 있어 생략할 수 있다 (`frameIndex` 미지정 = 비디오면 현재 프레임).
 */
export type AddAnnotationInput = Omit<
  EditorAnnotation,
  'id' | 'serverId' | 'isLocked' | 'isHidden' | 'frameIndex' | 'trackId'
> &
  Partial<Pick<EditorAnnotation, 'isLocked' | 'isHidden' | 'frameIndex' | 'trackId'>>;

export interface DrawingState {
  tool: EditorTool;
  points: Array<[number, number]>;
  classId: string;
  holeTargetId?: string;
}

function newClientId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `ed_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `ed_${Math.random().toString(36).slice(2, 10)}`;
}

export interface AnnotationEditorState {
  activeTool: EditorTool;
  activeClassId: string | null;
  stageScale: number;
  stagePosition: {x: number; y: number};
  imageSize: {width: number; height: number};
  annotations: EditorAnnotation[];
  selectedIds: string[];
  drawingState: DrawingState | null;
  clipboard: EditorAnnotation[];
  /** How many times the current clipboard has been pasted; drives an
   *  accumulating offset so repeated pastes don't stack on each other. */
  pasteCount: number;
  brushSize: number;
  showGrid: boolean;
  gridSize: number;
  objectOpacity: number;
  showLabels: boolean;
  showComments: boolean;
  showRuler: boolean;
  showCrosshair: boolean;
  fillMode: FillMode;
  colorMode: ColorMode;
  isDirty: boolean;
  lastSavedAt: number | null;

  sampleType: 'image' | 'video';
  currentFrame: number;
  totalFrames: number;
  fps: number;
  isPlaying: boolean;

  setTool: (tool: EditorTool) => void;
  setActiveClass: (classId: string | null) => void;
  setBrushSize: (size: number) => void;
  setShowGrid: (show: boolean) => void;
  setGridSize: (size: number) => void;
  setObjectOpacity: (opacity: number) => void;
  setShowLabels: (show: boolean) => void;
  setShowComments: (show: boolean) => void;
  setShowRuler: (show: boolean) => void;
  setShowCrosshair: (show: boolean) => void;
  setFillMode: (mode: FillMode) => void;
  setColorMode: (mode: ColorMode) => void;
  setSampleMeta: (meta: {
    sampleType: 'image' | 'video';
    totalFrames: number;
    fps: number;
  }) => void;
  setCurrentFrame: (frame: number) => void;
  setIsPlaying: (playing: boolean) => void;
  addKeyframe: (annotationId: string, targetFrame: number) => string | null;
  /**
   * Promote a synthesized (interpolated/held) track frame into a real, editable
   * keyframe carrying `geometry`. Used when a labeler edits a tracked object on a
   * frame that has no keyframe of its own — the edit and the new keyframe land in
   * a single undo step. Returns the new (or in-place updated) annotation id, or
   * null when the track has no existing keyframe to copy class/type metadata from.
   */
  materializeKeyframe: (params: {
    trackId: string;
    frame: number;
    geometry: AnnotationGeometry;
  }) => string | null;
  /**
   * Promote several synthesized track frames at once. A batch edit over a
   * multi-object selection has to land in one undo step, and calling
   * `materializeKeyframe` per id would stack a step each *and* leave
   * `selectedIds` holding only the last one. Returns the ids created (or
   * updated in place), skipping tracks with no keyframe to copy metadata from.
   */
  materializeKeyframes: (
    params: Array<{trackId: string; frame: number; geometry: AnnotationGeometry}>
  ) => string[];
  /**
   * Replace the geometry of several annotations in **one** step (= one Ctrl+Z).
   * Calling `updateAnnotation` per id stacks an undo step per object, which
   * turns undoing a single vertex-cleanup run into dozens of keystrokes.
   * Unknown ids are ignored, and a call that changes nothing leaves the sample
   * clean rather than flagging it unsaved.
   */
  updateAnnotationsGeometry: (
    updates: Array<{id: string; geometry: AnnotationGeometry}>
  ) => void;
  /**
   * Delete some annotations and add others as a single edit — the primitive the
   * geometry conversions need. Deleting and adding separately reads as two
   * undo steps, so undoing one "convert to polygon" would take two Ctrl+Z.
   * Returns the ids of the added objects, which also become the selection.
   */
  replaceAnnotations: (removeIds: string[], inputs: AddAnnotationInput[]) => string[];
  /**
   * Merge the given annotations into a single track (fresh UUID), so they read
   * as one object across frames. Refuses mixed geometry types or two objects on
   * the same frame — a track can hold at most one keyframe per frame.
   */
  mergeIntoTrack: (
    ids: string[]
  ) => {ok: true; trackId: string} | {ok: false; reason: 'count' | 'type' | 'frame'};
  /**
   * Add a single annotation to an existing track. Refuses a geometry-type
   * mismatch or a frame already occupied on that track.
   */
  assignToTrack: (
    id: string,
    trackId: string
  ) => {ok: true} | {ok: false; reason: 'missing' | 'type' | 'frame'};
  /**
   * Remove the given annotations from their tracks. A track left with a single
   * keyframe is dissolved (its lone member also becomes track-less), since a
   * one-frame track carries no cross-frame meaning.
   */
  detachFromTrack: (ids: string[]) => void;
  copySelection: () => void;
  /**
   * Paste the clipboard. With `at` (image coords, e.g. the right-click
   * cursor), the pasted objects are
   * centered there; otherwise each successive paste is offset a bit further so
   * copies don't stack exactly on top of each other.
   */
  pasteClipboard: (opts?: {at?: {x: number; y: number}}) => string[];
  /** PowerPoint-style Ctrl+D: clone the current selection in place (offset),
   *  without touching the clipboard. Returns the new ids. */
  duplicateSelection: (offset?: {x: number; y: number}) => string[];
  cloneFromPrevious: (source: Annotation[]) => string[];
  setStageScale: (scale: number) => void;
  setStagePosition: (position: {x: number; y: number}) => void;
  setImageSize: (size: {width: number; height: number}) => void;
  addAnnotation: (input: AddAnnotationInput) => string;
  /**
   * 여러 어노테이션을 **한 번에** 추가한다 (= Ctrl+Z 한 번으로 전부 되돌아간다).
   *
   * 자동 라벨링처럼 한 동작이 여러 객체를 만드는 경로가 쓴다. `addAnnotation` 을
   * 반복 호출하면 undo 단계가 객체 수만큼 쌓여 사용자가 한 번의 실행을 되돌리려고
   * Ctrl+Z 를 수십 번 눌러야 한다. 그리기 도구가 아니므로 `activeTool` 은 건드리지
   * 않는다. 빈 배열은 아무 것도 하지 않고 `[]` 를 돌려준다.
   */
  addAnnotations: (inputs: AddAnnotationInput[]) => string[];
  updateAnnotation: (id: string, patch: Partial<EditorAnnotation>) => void;
  deleteAnnotations: (ids: string[]) => void;
  /** Replace the objects' draw order wholesale (the panel's drag-and-drop).
   *  Takes the complete id list in back→front order; ids not present are
   *  appended in their current relative order, so a stale list can't drop
   *  objects. */
  reorderAnnotations: (orderedIds: string[]) => void;
  /** PowerPoint's Arrange commands. The array is back→front, so 'front' moves
   *  the selection to the end and 'back' to the start; the step variants shift
   *  each selected object by one slot. */
  moveAnnotationsOrder: (
    ids: string[],
    mode: 'front' | 'forward' | 'backward' | 'back'
  ) => void;
  selectAnnotation: (id: string, mode?: SelectMode) => void;
  /** Replace the whole selection (range-select, select-all, etc.). */
  setSelection: (ids: string[]) => void;
  clearSelection: () => void;
  /** Move every selected (unlocked) object by an image-space delta — the
   *  PowerPoint-style arrow-key nudge. */
  nudgeSelection: (dx: number, dy: number) => void;
  toggleVisibility: (id: string) => void;
  toggleLock: (id: string) => void;
  /** Batch lock/hide for the multi-select panel actions. */
  setLockMany: (ids: string[], locked: boolean) => void;
  setHiddenMany: (ids: string[], hidden: boolean) => void;
  startDrawing: (state: DrawingState) => void;
  updateDrawing: (patch: Partial<DrawingState>) => void;
  endDrawing: () => void;
  loadAnnotations: (annotations: Annotation[]) => void;
  markSaved: (timestamp: number, persisted: EditorAnnotation[]) => void;
  resetEditor: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  /**
   * 배율을 지정 값으로 옮긴다. 뷰포트 중심을 고정해 두므로 100% → 400% 처럼
   * 크게 건너뛰어도 보고 있던 자리가 확대된다. `stageSize` 는 캔버스 뷰포트
   * 크기(CSS 픽셀).
   */
  zoomTo: (scale: number, stageSize: {width: number; height: number}) => void;
  fitToScreen: (stageSize: {width: number; height: number}) => void;
}

const INITIAL_STATE = {
  activeTool: 'select' as EditorTool,
  activeClassId: null as string | null,
  stageScale: 1,
  stagePosition: {x: 0, y: 0},
  imageSize: {width: 0, height: 0},
  annotations: [] as EditorAnnotation[],
  selectedIds: [] as string[],
  drawingState: null as DrawingState | null,
  clipboard: [] as EditorAnnotation[],
  pasteCount: 0,
  brushSize: 16,
  showGrid: false,
  gridSize: 50,
  ...DISPLAY_DEFAULTS,
  isDirty: false,
  lastSavedAt: null as number | null,
  sampleType: 'image' as 'image' | 'video',
  currentFrame: 0,
  totalFrames: 0,
  fps: 30,
  isPlaying: false,
};

function offsetGeometry(
  type: GeometryType,
  geometry: AnnotationGeometry,
  dx: number,
  dy: number
): AnnotationGeometry {
  if (type === 'rectangle' || type === 'rotated_rectangle') {
    const g = geometry as RectangleGeometry;
    return {...g, x: g.x + dx, y: g.y + dy};
  }
  if (type === 'ellipse') {
    const g = geometry as EllipseGeometry;
    return {...g, cx: g.cx + dx, cy: g.cy + dy};
  }
  if (type === 'bitmap') {
    const g = geometry as BitmapGeometry;
    return {...g, origin: [g.origin[0] + dx, g.origin[1] + dy]};
  }
  if (type === 'polygon') {
    const g = geometry as PolygonGeometry;
    return {
      exterior: g.exterior.map(([x, y]) => [x + dx, y + dy] as [number, number]),
      interiors: g.interiors?.map(ring =>
        ring.map(([x, y]) => [x + dx, y + dy] as [number, number])
      ),
    };
  }
  if (type === 'polyline') {
    const g = geometry as PolylineGeometry;
    return {
      points: g.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
    };
  }
  if (type === 'point') {
    const g = geometry as PointGeometry;
    return {x: g.x + dx, y: g.y + dy};
  }
  if (type === 'keypoints') {
    const g = geometry as KeypointsGeometry;
    return {
      ...g,
      nodes: g.nodes.map(n => ({...n, x: n.x + dx, y: n.y + dy})),
    };
  }
  return geometry;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Axis-aligned bounds of a single geometry, or null for unsupported types. */
function geometryBounds(
  type: GeometryType,
  geometry: AnnotationGeometry
): Bounds | null {
  const fromPoints = (pts: Array<[number, number]>): Bounds | null => {
    if (pts.length === 0) return null;
    const xs = pts.map(p => p[0]);
    const ys = pts.map(p => p[1]);
    return {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    };
  };
  if (type === 'rectangle' || type === 'rotated_rectangle') {
    const g = geometry as RectangleGeometry;
    return {minX: g.x, minY: g.y, maxX: g.x + g.width, maxY: g.y + g.height};
  }
  if (type === 'ellipse') {
    const g = geometry as EllipseGeometry;
    return {minX: g.cx - g.rx, minY: g.cy - g.ry, maxX: g.cx + g.rx, maxY: g.cy + g.ry};
  }
  if (type === 'bitmap') {
    const g = geometry as BitmapGeometry;
    return {
      minX: g.origin[0],
      minY: g.origin[1],
      maxX: g.origin[0] + g.width,
      maxY: g.origin[1] + g.height,
    };
  }
  if (type === 'polygon') return fromPoints((geometry as PolygonGeometry).exterior);
  if (type === 'polyline') return fromPoints((geometry as PolylineGeometry).points);
  if (type === 'point') {
    const g = geometry as PointGeometry;
    return {minX: g.x, minY: g.y, maxX: g.x, maxY: g.y};
  }
  if (type === 'keypoints') {
    return fromPoints((geometry as KeypointsGeometry).nodes.map(n => [n.x, n.y]));
  }
  return null;
}

/** Combined bounds across a set of annotations, or null when none are measurable. */
function clipboardBounds(items: EditorAnnotation[]): Bounds | null {
  let acc: Bounds | null = null;
  for (const a of items) {
    const b = geometryBounds(a.geometryType, a.geometry);
    if (!b) continue;
    acc = acc
      ? {
          minX: Math.min(acc.minX, b.minX),
          minY: Math.min(acc.minY, b.minY),
          maxX: Math.max(acc.maxX, b.maxX),
          maxY: Math.max(acc.maxY, b.maxY),
        }
      : b;
  }
  return acc;
}

// Geometry types that drop into the select tool the moment they finish drawing,
// so the labeler can immediately adjust/label the new object. Continuous tools
// (point, brush/eraser bitmap) keep their tool for rapid placement.
const SELECT_AFTER_DRAW = new Set<GeometryType>([
  'rectangle',
  'rotated_rectangle',
  'ellipse',
  'polygon',
  'polyline',
  'keypoints',
]);

/** undo 기록에 남기는 최대 단계 수. */
const HISTORY_LIMIT = 50;

/** 2D 스테이지 확대 한계 (배수). 상태바 배율 선택기가 함께 쓴다. */
export const STAGE_SCALE_MIN = 0.1;
export const STAGE_SCALE_MAX = 10;

function clampScale(scale: number): number {
  return Math.max(STAGE_SCALE_MIN, Math.min(STAGE_SCALE_MAX, scale));
}

function fromServer(annotation: Annotation): EditorAnnotation {
  return {
    id: annotation.id,
    serverId: annotation.id,
    classId: annotation.class_id,
    geometryType: annotation.geometry_type,
    geometry: annotation.geometry,
    isLocked: annotation.is_locked,
    isHidden: annotation.is_hidden,
    frameIndex: annotation.frame_index,
    trackId: annotation.track_id,
  };
}

export const useAnnotationEditor = create<AnnotationEditorState>()(
  temporal(
    (set, get) => ({
      ...INITIAL_STATE,
      ...loadDisplaySettings(),

      setTool: tool => set({activeTool: tool, drawingState: null, selectedIds: []}),
      setActiveClass: classId => set({activeClassId: classId}),
      setBrushSize: size => set({brushSize: Math.max(1, Math.min(256, size))}),
      setShowGrid: show => set({showGrid: show}),
      setGridSize: size => set({gridSize: Math.max(4, Math.min(500, size))}),
      setObjectOpacity: opacity => {
        set({objectOpacity: Math.max(0, Math.min(1, opacity))});
        persistDisplaySettings(pickDisplay(get()));
      },
      setShowLabels: show => {
        set({showLabels: show});
        persistDisplaySettings(pickDisplay(get()));
      },
      setShowComments: show => {
        set({showComments: show});
        persistDisplaySettings(pickDisplay(get()));
      },
      setShowRuler: show => {
        set({showRuler: show});
        persistDisplaySettings(pickDisplay(get()));
      },
      setShowCrosshair: show => {
        set({showCrosshair: show});
        persistDisplaySettings(pickDisplay(get()));
      },
      setFillMode: mode => {
        set({fillMode: mode});
        persistDisplaySettings(pickDisplay(get()));
      },
      setColorMode: mode => {
        set({colorMode: mode});
        persistDisplaySettings(pickDisplay(get()));
      },
      setSampleMeta: meta =>
        set({
          sampleType: meta.sampleType,
          totalFrames: Math.max(0, meta.totalFrames),
          fps: meta.fps > 0 ? meta.fps : 30,
          currentFrame: 0,
          isPlaying: false,
        }),
      setCurrentFrame: frame =>
        set(state => ({
          currentFrame: Math.max(
            0,
            Math.min(frame, Math.max(0, state.totalFrames - 1))
          ),
        })),
      setIsPlaying: playing => set({isPlaying: playing}),
      addKeyframe: (annotationId, targetFrame) => {
        const state = get();
        const source = state.annotations.find(a => a.id === annotationId);
        if (!source) return null;
        const trackId =
          source.trackId ??
          (typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `tr_${Math.random().toString(36).slice(2, 10)}`);
        const updates: EditorAnnotation[] =
          source.trackId === trackId
            ? state.annotations
            : state.annotations.map(a => (a.id === annotationId ? {...a, trackId} : a));
        // Prefer the interpolated pose at the target frame — the geometry the
        // object already shows on-canvas between keyframes — so pressing "Add
        // keyframe" pins the object where it appears, not where its source
        // keyframe sits. Falls back to the source geometry for an untracked or
        // single-keyframe object (interpolation returns null).
        const trackKeyframes: Keyframe[] = source.trackId
          ? state.annotations
              .filter(
                a =>
                  a.trackId === source.trackId &&
                  a.frameIndex !== null &&
                  a.frameIndex !== undefined
              )
              .map(a => ({frame: a.frameIndex as number, geometry: a.geometry}))
          : [];
        const geometry =
          (source.trackId
            ? interpolateGeometry(source.geometryType, targetFrame, trackKeyframes)
            : null) ?? source.geometry;
        const id = newClientId();
        const clone: EditorAnnotation = {
          id,
          serverId: null,
          classId: source.classId,
          geometryType: source.geometryType,
          geometry,
          isLocked: source.isLocked,
          isHidden: source.isHidden,
          frameIndex: targetFrame,
          trackId,
        };
        set({
          annotations: [...updates, clone],
          selectedIds: [id],
          isDirty: true,
        });
        return id;
      },

      materializeKeyframe: ({trackId, frame, geometry}) => {
        const state = get();
        // Editing an existing keyframe should update it in place. This normally
        // can't happen (a frame with a keyframe shows a real, not synthesized,
        // object), but guard against it so we never duplicate a frame.
        const existing = state.annotations.find(
          a => a.trackId === trackId && a.frameIndex === frame
        );
        if (existing) {
          set({
            annotations: state.annotations.map(a =>
              a.id === existing.id ? {...a, geometry} : a
            ),
            selectedIds: [existing.id],
            isDirty: true,
          });
          return existing.id;
        }
        // Copy class/type/visibility from any existing keyframe of the track.
        const template = state.annotations.find(a => a.trackId === trackId);
        if (!template) return null;
        const id = newClientId();
        const clone: EditorAnnotation = {
          id,
          serverId: null,
          classId: template.classId,
          geometryType: template.geometryType,
          geometry,
          isLocked: false,
          isHidden: template.isHidden,
          frameIndex: frame,
          trackId,
        };
        set({
          annotations: [...state.annotations, clone],
          selectedIds: [id],
          isDirty: true,
        });
        return id;
      },

      materializeKeyframes: params => {
        if (params.length === 0) return [];
        const state = get();
        const next = [...state.annotations];
        const ids: string[] = [];
        for (const {trackId, frame, geometry} of params) {
          // Same guard as the single-id version: a track holds at most one
          // keyframe per frame, so an occupied frame is edited in place.
          const occupied = next.findIndex(
            a => a.trackId === trackId && a.frameIndex === frame
          );
          if (occupied >= 0) {
            next[occupied] = {...next[occupied], geometry};
            ids.push(next[occupied].id);
            continue;
          }
          const template = next.find(a => a.trackId === trackId);
          if (!template) continue;
          const id = newClientId();
          ids.push(id);
          next.push({
            id,
            serverId: null,
            classId: template.classId,
            geometryType: template.geometryType,
            geometry,
            isLocked: false,
            isHidden: template.isHidden,
            frameIndex: frame,
            trackId,
          });
        }
        if (ids.length === 0) return [];
        // One set is one undo step, and every promoted keyframe stays selected.
        set({annotations: next, selectedIds: ids, isDirty: true});
        return ids;
      },

      updateAnnotationsGeometry: updates => {
        if (updates.length === 0) return;
        set(state => {
          const byId = new Map(updates.map(u => [u.id, u.geometry] as const));
          let touched = false;
          const next = state.annotations.map(a => {
            const geometry = byId.get(a.id);
            if (geometry === undefined) return a;
            touched = true;
            return {...a, geometry};
          });
          // A call that matched nothing must not flag the sample unsaved, and
          // must not push a history entry either.
          return touched ? {annotations: next, isDirty: true} : {};
        });
      },

      replaceAnnotations: (removeIds, inputs) => {
        if (removeIds.length === 0 && inputs.length === 0) return [];
        const {currentFrame, sampleType} = get();
        const ids: string[] = [];
        const items: EditorAnnotation[] = inputs.map(input => {
          const id = newClientId();
          ids.push(id);
          return {
            id,
            serverId: null,
            classId: input.classId,
            geometryType: input.geometryType,
            geometry: input.geometry,
            isLocked: input.isLocked ?? false,
            isHidden: input.isHidden ?? false,
            frameIndex:
              input.frameIndex !== undefined
                ? input.frameIndex
                : sampleType === 'video'
                  ? currentFrame
                  : null,
            trackId: input.trackId ?? null,
          };
        });
        const removing = new Set(removeIds);
        // Delete and add in the same set, so a conversion is one undo step.
        set(state => ({
          annotations: [
            ...state.annotations.filter(a => !removing.has(a.id)),
            ...items,
          ],
          selectedIds: ids,
          isDirty: true,
        }));
        return ids;
      },

      mergeIntoTrack: ids => {
        const state = get();
        const items = state.annotations.filter(a => ids.includes(a.id));
        if (items.length < 2) return {ok: false, reason: 'count'};
        const type = items[0].geometryType;
        if (items.some(a => a.geometryType !== type)) {
          return {ok: false, reason: 'type'};
        }
        // A track holds at most one keyframe per frame.
        const frames = items.map(a => a.frameIndex ?? null);
        const seen = new Set<number>();
        for (const f of frames) {
          if (f === null) continue;
          if (seen.has(f)) return {ok: false, reason: 'frame'};
          seen.add(f);
        }
        const trackId =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `tr_${Math.random().toString(36).slice(2, 10)}`;
        const idSet = new Set(ids);
        set({
          annotations: state.annotations.map(a =>
            idSet.has(a.id) ? {...a, trackId} : a
          ),
          isDirty: true,
        });
        return {ok: true, trackId};
      },

      assignToTrack: (id, trackId) => {
        const state = get();
        const target = state.annotations.find(a => a.id === id);
        const members = state.annotations.filter(
          a => a.trackId === trackId && a.id !== id
        );
        if (!target || members.length === 0) return {ok: false, reason: 'missing'};
        if (members.some(a => a.geometryType !== target.geometryType)) {
          return {ok: false, reason: 'type'};
        }
        if (
          target.frameIndex !== null &&
          target.frameIndex !== undefined &&
          members.some(a => a.frameIndex === target.frameIndex)
        ) {
          return {ok: false, reason: 'frame'};
        }
        set({
          annotations: state.annotations.map(a => (a.id === id ? {...a, trackId} : a)),
          isDirty: true,
        });
        return {ok: true};
      },

      detachFromTrack: ids => {
        const state = get();
        const idSet = new Set(ids);
        // Tracks that lose a member here may fall to a single keyframe; a
        // one-frame track has no cross-frame meaning, so dissolve it too.
        const affectedTracks = new Set(
          state.annotations
            .filter(a => idSet.has(a.id) && a.trackId)
            .map(a => a.trackId as string)
        );
        let annotations = state.annotations.map(a =>
          idSet.has(a.id) ? {...a, trackId: null} : a
        );
        for (const trackId of affectedTracks) {
          const remaining = annotations.filter(a => a.trackId === trackId);
          if (remaining.length === 1) {
            const loneId = remaining[0].id;
            annotations = annotations.map(a =>
              a.id === loneId ? {...a, trackId: null} : a
            );
          }
        }
        set({annotations, isDirty: true});
      },

      copySelection: () =>
        // Fresh clipboard resets the accumulating paste offset.
        set(state => ({
          clipboard: state.annotations.filter(a => state.selectedIds.includes(a.id)),
          pasteCount: 0,
        })),

      pasteClipboard: opts => {
        const current = get();
        if (current.clipboard.length === 0) return [];

        const at = opts?.at;
        const bounds = clipboardBounds(current.clipboard);
        let dx: number;
        let dy: number;
        // Advance the offset only for stacked (non-positioned) pastes.
        let nextPasteCount = current.pasteCount;
        if (at && bounds) {
          // Center the pasted objects on the target point (e.g. the cursor).
          dx = at.x - (bounds.minX + bounds.maxX) / 2;
          dy = at.y - (bounds.minY + bounds.maxY) / 2;
        } else {
          // Each successive paste steps a bit further so copies don't stack.
          nextPasteCount = current.pasteCount + 1;
          dx = 10 * nextPasteCount;
          dy = 10 * nextPasteCount;
        }

        const newIds: string[] = [];
        const copies = current.clipboard.map(src => {
          const id = newClientId();
          newIds.push(id);
          return {
            ...src,
            id,
            serverId: null,
            geometry: offsetGeometry(src.geometryType, src.geometry, dx, dy),
          };
        });
        set(state => ({
          annotations: [...state.annotations, ...copies],
          selectedIds: newIds,
          pasteCount: nextPasteCount,
          isDirty: true,
        }));
        return newIds;
      },

      duplicateSelection: offset => {
        const current = get();
        const sources = current.annotations.filter(a =>
          current.selectedIds.includes(a.id)
        );
        if (sources.length === 0) return [];
        const dx = offset?.x ?? 10;
        const dy = offset?.y ?? 10;
        const newIds: string[] = [];
        const copies = sources.map(src => {
          const id = newClientId();
          newIds.push(id);
          return {
            ...src,
            id,
            serverId: null,
            geometry: offsetGeometry(src.geometryType, src.geometry, dx, dy),
          };
        });
        set(state => ({
          annotations: [...state.annotations, ...copies],
          selectedIds: newIds,
          isDirty: true,
        }));
        return newIds;
      },

      cloneFromPrevious: source => {
        if (source.length === 0) return [];
        const {currentFrame, sampleType} = get();
        const newIds: string[] = [];
        const clones: EditorAnnotation[] = source.map(a => {
          const id = newClientId();
          newIds.push(id);
          return {
            id,
            serverId: null,
            classId: a.class_id,
            geometryType: a.geometry_type,
            geometry: a.geometry,
            isLocked: false,
            isHidden: false,
            frameIndex: sampleType === 'video' ? currentFrame : null,
            trackId: null,
          };
        });
        set(state => ({
          annotations: [...state.annotations, ...clones],
          selectedIds: newIds,
          isDirty: true,
        }));
        return newIds;
      },
      setStageScale: scale => set({stageScale: clampScale(scale)}),
      setStagePosition: position => set({stagePosition: position}),
      setImageSize: size => set({imageSize: size}),

      addAnnotation: input => {
        const id = newClientId();
        const {currentFrame, sampleType} = get();
        const next: EditorAnnotation = {
          id,
          serverId: null,
          classId: input.classId,
          geometryType: input.geometryType,
          geometry: input.geometry,
          isLocked: input.isLocked ?? false,
          isHidden: input.isHidden ?? false,
          frameIndex:
            input.frameIndex !== undefined
              ? input.frameIndex
              : sampleType === 'video'
                ? currentFrame
                : null,
          trackId: input.trackId ?? null,
        };
        set(state => ({
          annotations: [...state.annotations, next],
          selectedIds: [id],
          // Finishing a discrete shape hands control to the select tool with the
          // new object selected; the drawing preview is no longer needed.
          ...(SELECT_AFTER_DRAW.has(input.geometryType)
            ? {activeTool: 'select' as EditorTool, drawingState: null}
            : {}),
          isDirty: true,
        }));
        return id;
      },

      addAnnotations: inputs => {
        if (inputs.length === 0) return [];
        const {currentFrame, sampleType} = get();
        const ids: string[] = [];
        const items: EditorAnnotation[] = inputs.map(input => {
          const id = newClientId();
          ids.push(id);
          return {
            id,
            serverId: null,
            classId: input.classId,
            geometryType: input.geometryType,
            geometry: input.geometry,
            isLocked: input.isLocked ?? false,
            isHidden: input.isHidden ?? false,
            frameIndex:
              input.frameIndex !== undefined
                ? input.frameIndex
                : sampleType === 'video'
                  ? currentFrame
                  : null,
            trackId: input.trackId ?? null,
          };
        });
        // 한 번의 set 이 한 번의 undo 단계다 (cloneFromPrevious 와 같은 이유).
        set(state => ({
          annotations: [...state.annotations, ...items],
          selectedIds: ids,
          isDirty: true,
        }));
        return ids;
      },

      updateAnnotation: (id, patch) =>
        set(state => ({
          annotations: state.annotations.map(a => (a.id === id ? {...a, ...patch} : a)),
          isDirty: true,
        })),

      deleteAnnotations: ids =>
        set(state => ({
          annotations: state.annotations.filter(a => !ids.includes(a.id)),
          selectedIds: state.selectedIds.filter(id => !ids.includes(id)),
          isDirty: true,
        })),

      reorderAnnotations: orderedIds =>
        set(state => {
          const byId = new Map(state.annotations.map(a => [a.id, a] as const));
          const next: EditorAnnotation[] = [];
          const taken = new Set<string>();
          for (const id of orderedIds) {
            const a = byId.get(id);
            if (!a || taken.has(id)) continue;
            taken.add(id);
            next.push(a);
          }
          // Anything the caller didn't mention (a filtered-out row, a stale
          // list) keeps its place at the back rather than vanishing.
          for (const a of state.annotations) {
            if (!taken.has(a.id)) next.push(a);
          }
          if (next.length === state.annotations.length) {
            const unchanged = next.every((a, i) => a === state.annotations[i]);
            if (unchanged) return {};
          }
          return {annotations: next, isDirty: true};
        }),

      moveAnnotationsOrder: (ids, mode) =>
        set(state => {
          const moving = new Set(ids);
          if (moving.size === 0) return {};
          const list = [...state.annotations];
          if (mode === 'front' || mode === 'back') {
            // Stable partition: the moved objects keep their relative order and
            // land together at one end.
            const picked = list.filter(a => moving.has(a.id));
            const rest = list.filter(a => !moving.has(a.id));
            if (picked.length === 0) return {};
            const next = mode === 'front' ? [...rest, ...picked] : [...picked, ...rest];
            return next.every((a, i) => a === state.annotations[i])
              ? {}
              : {annotations: next, isDirty: true};
          }
          // One-slot step. Walking from the destination end means a run of
          // selected objects shifts as a block instead of collapsing into each
          // other, and a selected object never swaps past another selected one.
          let moved = false;
          if (mode === 'forward') {
            for (let i = list.length - 2; i >= 0; i--) {
              if (moving.has(list[i].id) && !moving.has(list[i + 1].id)) {
                [list[i], list[i + 1]] = [list[i + 1], list[i]];
                moved = true;
              }
            }
          } else {
            for (let i = 1; i < list.length; i++) {
              if (moving.has(list[i].id) && !moving.has(list[i - 1].id)) {
                [list[i], list[i - 1]] = [list[i - 1], list[i]];
                moved = true;
              }
            }
          }
          return moved ? {annotations: list, isDirty: true} : {};
        }),

      selectAnnotation: (id, mode = 'replace') =>
        set(state => {
          if (mode === 'add') {
            return state.selectedIds.includes(id)
              ? {}
              : {selectedIds: [...state.selectedIds, id]};
          }
          if (mode === 'toggle') {
            if (state.selectedIds.includes(id)) {
              return {selectedIds: state.selectedIds.filter(x => x !== id)};
            }
            return {selectedIds: [...state.selectedIds, id]};
          }
          return {selectedIds: [id]};
        }),

      setSelection: ids => set({selectedIds: [...ids]}),

      clearSelection: () => set({selectedIds: []}),

      nudgeSelection: (dx, dy) =>
        set(state => {
          if (state.selectedIds.length === 0 || (dx === 0 && dy === 0)) return {};
          const sel = new Set(state.selectedIds);
          let changed = false;
          const annotations = state.annotations.map(a => {
            if (!sel.has(a.id) || a.isLocked) return a;
            changed = true;
            return {
              ...a,
              geometry: offsetGeometry(a.geometryType, a.geometry, dx, dy),
            };
          });
          return changed ? {annotations, isDirty: true} : {};
        }),

      toggleVisibility: id =>
        set(state => ({
          annotations: state.annotations.map(a =>
            a.id === id ? {...a, isHidden: !a.isHidden} : a
          ),
          isDirty: true,
        })),

      toggleLock: id =>
        set(state => ({
          annotations: state.annotations.map(a =>
            a.id === id ? {...a, isLocked: !a.isLocked} : a
          ),
          isDirty: true,
        })),

      setLockMany: (ids, locked) =>
        set(state => {
          const sel = new Set(ids);
          return {
            annotations: state.annotations.map(a =>
              sel.has(a.id) ? {...a, isLocked: locked} : a
            ),
            isDirty: true,
          };
        }),

      setHiddenMany: (ids, hidden) =>
        set(state => {
          const sel = new Set(ids);
          return {
            annotations: state.annotations.map(a =>
              sel.has(a.id) ? {...a, isHidden: hidden} : a
            ),
            isDirty: true,
          };
        }),

      startDrawing: state => set({drawingState: state}),
      updateDrawing: patch =>
        set(state => ({
          drawingState: state.drawingState ? {...state.drawingState, ...patch} : null,
        })),
      endDrawing: () => set({drawingState: null}),

      loadAnnotations: annotations => {
        set({
          annotations: annotations.map(fromServer),
          selectedIds: [],
          drawingState: null,
          isDirty: false,
        });
        clearHistory();
      },

      markSaved: (timestamp, persisted) =>
        set({
          annotations: persisted,
          lastSavedAt: timestamp,
          isDirty: false,
        }),

      resetEditor: () => {
        // Preserve user display preferences across sample changes.
        set({...INITIAL_STATE, ...pickDisplay(get())});
        clearHistory();
      },

      zoomIn: () => set(state => ({stageScale: clampScale(state.stageScale * 1.2)})),
      zoomOut: () => set(state => ({stageScale: clampScale(state.stageScale / 1.2)})),

      zoomTo: (scale, stageSize) =>
        set(state => {
          const next = clampScale(scale);
          const ratio = next / (state.stageScale || 1);
          const cx = stageSize.width / 2;
          const cy = stageSize.height / 2;
          return {
            stageScale: next,
            stagePosition: {
              x: cx - (cx - state.stagePosition.x) * ratio,
              y: cy - (cy - state.stagePosition.y) * ratio,
            },
          };
        }),

      fitToScreen: stageSize => {
        const {imageSize} = get();
        if (!imageSize.width || !imageSize.height) return;
        // Scale the image to fill the available canvas (no 1x cap) so smaller
        // images still occupy the whole central viewport rather than sitting
        // tiny in the middle. Aspect ratio is preserved by taking the smaller
        // of the two axis ratios.
        const scale = Math.min(
          stageSize.width / imageSize.width,
          stageSize.height / imageSize.height
        );
        const next = clampScale(scale);
        set({
          stageScale: next,
          stagePosition: {
            x: (stageSize.width - imageSize.width * next) / 2,
            y: (stageSize.height - imageSize.height * next) / 2,
          },
        });
      },
    }),
    {
      partialize: state => ({annotations: state.annotations}),
      limit: HISTORY_LIMIT,
      equality: (a, b) => a.annotations === b.annotations,
    }
  )
);

// --- 드래그 제스처 ------------------------------------------------------------

type HistorySnapshot = Pick<AnnotationEditorState, 'annotations'>;

/**
 * 진행 중인 제스처. `start` 는 제스처를 시작할 때의 기록 대상 상태이고, 그 사이에
 * 기록이 비워지면(표본 불러오기 등) null 이 되어 끝날 때 아무것도 남기지 않는다.
 */
let gesture: {start: HistorySnapshot | null} | null = null;

function historySnapshot(): HistorySnapshot {
  const {annotations} = useAnnotationEditor.getState();
  return {annotations};
}

/**
 * 드래그 한 번을 undo 한 단계로 묶기 시작한다. 드래그 중에는 움직일 때마다 상태를
 * 바꾸므로 그대로 두면 Ctrl+Z 가 지나온 궤적을 한 칸씩 되돌아간다. 끝날 때까지
 * 기록을 멈추고 `endEditGesture` 가 시작 상태 하나만 남긴다.
 */
export function beginEditGesture(): void {
  if (gesture) return;
  gesture = {start: historySnapshot()};
  useAnnotationEditor.temporal.getState().pause();
}

/** 제스처를 끝낸다. 상태가 바뀌었으면 시작 상태를 undo 한 단계로 남긴다. */
export function endEditGesture(): void {
  if (!gesture) return;
  const {start} = gesture;
  gesture = null;
  const temporal = useAnnotationEditor.temporal;
  temporal.getState().resume();
  if (!start) return;
  const now = historySnapshot();
  if (start.annotations === now.annotations) return;
  temporal.setState(state => ({
    pastStates: [...state.pastStates, start].slice(-HISTORY_LIMIT),
    futureStates: [],
  }));
}

/** 기록을 비운다. 진행 중인 제스처는 시작 상태를 잊어 비운 기록을 되살리지 않는다. */
function clearHistory(): void {
  if (gesture) gesture.start = null;
  useAnnotationEditor.temporal.getState().clear();
}
