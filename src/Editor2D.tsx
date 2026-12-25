import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {
  AlertCircle,
  Boxes,
  Loader2,
  MessagesSquare,
  Settings2,
  Shapes,
  Tags,
} from 'lucide-react';
import {toast} from 'sonner';

import CanvasContextMenu, {
  type CanvasContextMenuState,
} from '@/components/CanvasContextMenu';
import CanvasViewport from '@/components/CanvasViewport';
import ClassesPanel from '@/components/ClassesPanel';
import DisplaySettingsPanel from '@/components/DisplaySettingsPanel';
import EditorFooter from '@/components/EditorFooter';
import EditorHeader from '@/components/EditorHeader';
import EditorLockBanner from '@/components/EditorLockBanner';
import IssueMarkersOverlay, {type CommentDraft} from '@/components/IssueMarkersOverlay';
import IssuesPanel from '@/components/IssuesPanel';
import Minimap from '@/components/Minimap';
import ObjectProperties from '@/components/ObjectProperties';
import ObjectsPanel from '@/components/ObjectsPanel';
import PolygonCleanupPanel from '@/components/PolygonCleanupPanel';
import PolygonCleanupPreviewOverlay, {
  type PolygonCleanupPreview,
} from '@/components/PolygonCleanupPreviewOverlay';
import RawDataDialog from '@/components/RawDataDialog';
import RulerCrosshairOverlay from '@/components/RulerCrosshairOverlay';
import ShortcutsDialog from '@/components/ShortcutsDialog';
import TagsPanel from '@/components/TagsPanel';
import TimelinePanel from '@/components/TimelinePanel';
import ToolHintsOverlay from '@/components/ToolHintsOverlay';
import ToolSidebar, {type ToolClassOption} from '@/components/ToolSidebar';
import ClassEditorDialog from '@/components/ClassEditorDialog';
import TagMetaEditorDialog, {
  type TagMetaPayload,
} from '@/components/TagMetaEditorDialog';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/ui/tabs';
import {
  editorKindOf,
  kindTools,
  toolForShortcut,
  type ToolFeatures,
} from '@/constants/tools';
import {
  DEFAULT_CLASS_GEOMETRY,
  EDITOR_GEOMETRIES,
  isEditableRow,
  isEditorClass,
  keptSaveItem,
} from '@/constants/geometries';
import {
  useAnnotations,
  useAnnotationTags,
  useClasses,
  useClassGeometryUsage,
  useCreateClass,
  useCreateIssue,
  useCreateTagMeta,
  useCurrentUserId,
  useDeleteIssue,
  useFetchAnnotations,
  useHostFeatures,
  useHostFunctions,
  useKeypointPresets,
  usePrefetchNeighbor,
  useRefreshAnnotations,
  useRemoveAnnotationTag,
  useRemoveSampleTag,
  useReplaceAnnotations,
  useSample,
  useSampleIssues,
  useSampleTags,
  useSiblingSamples,
  useTagMetas,
  useUpdateClass,
  useUpdateIssueStatus,
  useUpdateSampleStatus,
  useUpdateTagMeta,
  useUploadSampleOverlay,
  useUpsertAnnotationTag,
  useUpsertSampleTag,
  useWritable,
} from '@/host/hooks';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import {useResizableSidebar} from '@/lib/useResizableSidebar';
import {renderAnnotationOverlayBlob} from '@/lib/annotation-overlay';
import type {ReplaceAnnotationsItem} from '@/types/annotation';
import {editableGeometries} from '@/lib/class-geometry';
import {interpolateGeometry, type Keyframe} from '@/lib/interpolation';
import {skeletonSettingsFromPreset} from '@/lib/keypoint-skeleton';
import {
  bitmapGeometryToPolygons,
  mergeBitmapGeometries,
  polygonToBitmapGeometry,
} from '@/lib/mask-ops';
import {
  type AngleSnap,
  cleanupPolygon,
  type CleanupMode,
  type CleanupStats,
} from '@/lib/polygon-cleanup';
import {
  STAGE_SCALE_MAX,
  STAGE_SCALE_MIN,
  useAnnotationEditor,
  type EditorAnnotation,
  type EditorTool,
  type SelectMode,
} from '@/store/annotation-editor';
import type {
  AnnotationGeometry,
  AnnotationRow,
  BitmapGeometry,
  ClassDef,
  ClassGeometryType,
  EllipseGeometry,
  GeometryType,
  IssueStatus,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
  Sample,
  SampleStatus,
  TagMeta,
} from '@/types/dataset';

const AUTOSAVE_MS = 30_000;

const SIDEBAR_MIN_WIDTH = 220;
const SIDEBAR_MAX_WIDTH = 640;
const SIDEBAR_DEFAULT_WIDTH = 288;
const SIDEBAR_WIDTH_STORAGE_KEY = 'cvp.annotate.sidebarWidth';

// 사이드바 탭 시인성 단계(@container/tabs 기준): 아이콘은 항상 남기고, 라벨을
// 붙일 폭이 없으면 라벨만 감춘다(이름은 hover 시 title 툴팁으로 보인다).
// 상단 탭은 3 ~ 5개다(속성은 오브젝트 목록의 행별 접이식 패널로 들어간다). 태그 · 이슈 탭은 host 의
// 선택 묶음이 있을 때만 있다.
const TAB_ICON_CLASS = 'h-3.5 w-3.5 shrink-0';
const TAB_LABEL_CLASS = 'hidden min-w-0 truncate @[28rem]/tabs:inline';
// Tailwind 가 찾도록 클래스 이름을 통째로 적는다.
const TAB_GRID_COLS: Record<number, string> = {
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};
/**
 * Drawing tools allowed for a class's geometry type, or null for unconstrained
 * ('any'/non-image). Used to auto-select a matching tool when the class changes.
 */
function drawToolsForGeometry(geometryType: string | undefined): EditorTool[] | null {
  switch (geometryType) {
    case 'rectangle':
      return ['rectangle'];
    case 'rotated_rectangle':
      return ['rotated-rectangle'];
    case 'ellipse':
      return ['ellipse'];
    case 'polygon':
      return ['polygon'];
    case 'polyline':
      return ['polyline'];
    case 'point':
      return ['point'];
    case 'keypoints':
      return ['keypoint'];
    case 'bitmap':
      return ['brush', 'eraser'];
    default:
      return null;
  }
}

/** Geometry a drawing tool produces, or null for non-geometry tools (select/pan). */
function toolGeometry(tool: EditorTool): GeometryType | null {
  switch (tool) {
    case 'rectangle':
      return 'rectangle';
    case 'rotated-rectangle':
      return 'rotated_rectangle';
    case 'ellipse':
      return 'ellipse';
    case 'polygon':
      return 'polygon';
    case 'polyline':
      return 'polyline';
    case 'point':
      return 'point';
    case 'keypoint':
      return 'keypoints';
    case 'brush':
    case 'eraser':
      return 'bitmap';
    default:
      return null;
  }
}

/** A class can be drawn with a tool when its geometry matches or is wildcard. */
function classMatchesGeometry(c: ClassDef, geom: GeometryType): boolean {
  return c.geometry_type === geom || c.geometry_type === 'any';
}

interface QuickClassForm {
  name: string;
  color: string;
  geometryType: ClassGeometryType;
  hotkey: string;
  /** Selected keypoint skeleton preset (only for keypoint geometries). */
  keypointPresetId: string | null;
}

const DEFAULT_QUICK_CLASS_FORM: QuickClassForm = {
  name: '',
  color: '#007AFF',
  geometryType: 'rectangle',
  hotkey: '',
  keypointPresetId: null,
};

/** 동영상 샘플의 프레임 수와 fps. 메타데이터에 fps 가 없으면 30 으로 본다. */
function videoMetaOf(sample: Sample): {totalFrames: number; fps: number} {
  const meta = (sample.metadata ?? {}) as Record<string, unknown>;
  return {
    totalFrames:
      sample.frame_count ??
      (typeof meta.frame_count === 'number' ? meta.frame_count : 0),
    fps:
      typeof meta.fps === 'number'
        ? meta.fps
        : typeof meta.frame_rate === 'number'
          ? meta.frame_rate
          : 30,
  };
}

/** 저장한 시각. host 의 형식을 모르므로 브라우저 시간대의 24시간 `HH:mm:ss` 로 적는다. */
const SAVED_TIME_FORMAT = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function formatTime(ms: number | null): string {
  if (!ms) return '';
  return SAVED_TIME_FORMAT.format(ms);
}

/**
 * 오브젝트 행의 접이식 속성에 붙는 객체 태그 블록. 어느 행이든 펼칠 수 있으므로
 * 페이지의 "선택된 객체" 상태에 기대지 않고 행마다 자기 태그를 직접 조회한다.
 * 서버 id가 없는(아직 저장 전) 객체는 붙일 곳이 없어 안내 문구만 보여준다.
 */
function AnnotationObjectTags({
  serverAnnotationId,
  tagMetas,
}: {
  serverAnnotationId: string | null;
  tagMetas: TagMeta[];
}) {
  const {t} = useEditorI18n();
  const {data: tags = []} = useAnnotationTags(serverAnnotationId ?? undefined);
  const upsertMutation = useUpsertAnnotationTag();
  const removeMutation = useRemoveAnnotationTag();
  const appliedTags = useMemo(
    () => tags.map(tg => ({id: tg.id, tag_meta_id: tg.tag_meta_id, value: tg.value})),
    [tags]
  );
  if (!serverAnnotationId) {
    return (
      <div className="flex flex-col gap-1 p-3">
        <h3 className="text-sm font-semibold">{t('annotate.properties.objectTags')}</h3>
        <p className="text-xs text-muted-foreground">
          {t('annotate.properties.tagsUnsavedHint')}
        </p>
      </div>
    );
  }
  return (
    <TagsPanel
      title={t('annotate.properties.objectTags')}
      tagMetas={tagMetas}
      appliedTags={appliedTags}
      availableScope="annotation"
      collapsible
      onAdd={(tagMetaId, value) =>
        void upsertMutation.mutateAsync({
          annotationId: serverAnnotationId,
          tagMetaId,
          value,
        })
      }
      onRemove={id => void removeMutation.mutateAsync(id)}
      onValueChange={(id, value) => {
        const existing = tags.find(tg => tg.id === id);
        if (!existing) return;
        void upsertMutation.mutateAsync({
          annotationId: serverAnnotationId,
          tagMetaId: existing.tag_meta_id,
          value,
        });
      }}
    />
  );
}

export interface Editor2DProps {
  /** 여는 샘플. 앱이 불러온 뒤에 그린다(불러오는 중 · 없는 샘플 안내는 앱의 몫이다). */
  sampleId: string;
  /** 샘플의 데이터셋. */
  datasetId: string;
  /** 키포인트 프리셋을 읽는 프로젝트. */
  projectId: string | undefined;
  /** 같은 데이터셋의 다른 샘플을 연다(이전 · 다음 · 목록에서 고르기). */
  onOpenSample: (sampleId: string) => void;
  /** 편집기를 떠나 샘플 목록으로 간다. */
  onBack: () => void;
  /** 키포인트 프리셋 관리 화면으로 간다. 주지 않으면 클래스 대화상자에 관리 링크가 없다. */
  onOpenKeypointPresets?: () => void;
}

/**
 * 2D(이미지 · 동영상) 라벨링 편집기. 앱의 데이터는 host 포트(`host/host.ts`)로만 받고,
 * 주소 · 화면 이동은 props 로 받는다(docs/guides/editor-boundary.md).
 */
export default function Editor2D({
  sampleId,
  datasetId,
  projectId,
  onOpenSample,
  onBack,
  onOpenKeypointPresets,
}: Editor2DProps) {
  const {writable, lockReason} = useWritable(datasetId);
  const {t} = useEditorI18n();
  const {getSampleContent, saveErrorKind, errorText} = useHostFunctions();
  const fetchAnnotations = useFetchAnnotations();
  const prefetchNeighbor = usePrefetchNeighbor();
  const refreshAnnotations = useRefreshAnnotations();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const viewportObserverRef = useRef<ResizeObserver | null>(null);
  const [stageSize, setStageSize] = useState({width: 800, height: 600});

  // Callback ref: attach a live ResizeObserver the moment the viewport element
  // mounts. The viewport is rendered only after the loading/guard early returns,
  // so a plain useRef + useEffect([]) would attach to a stale (or null) target
  // and leave stageSize wrong — clipping the canvas. The callback ref re-attaches
  // on every mount and stays live, so the Stage always matches the viewport.
  const setViewportRef = useCallback((el: HTMLDivElement | null) => {
    viewportObserverRef.current?.disconnect();
    viewportObserverRef.current = null;
    viewportRef.current = el;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const {width, height} = entry.contentRect;
        if (width > 0 && height > 0) setStageSize({width, height});
      }
    });
    ro.observe(el);
    viewportObserverRef.current = ro;
  }, []);
  const [imageBlobUrl, setImageBlobUrl] = useState<string | null>(null);
  const [videoBlobUrl, setVideoBlobUrl] = useState<string | null>(null);
  // Media (image/video) download failure, surfaced as an error overlay.
  // mediaReloadKey is bumped by the retry button to re-run the fetch effect.
  const [mediaError, setMediaError] = useState(false);
  const [mediaReloadKey, setMediaReloadKey] = useState(0);
  const [cursor, setCursor] = useState<{x: number; y: number} | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaveOk, setLastSaveOk] = useState(false);
  const [saveError, setSaveError] = useState<'conflict' | 'failed' | 'locked' | null>(
    null
  );
  const [sidebarTab, setSidebarTab] = useState('objects');
  // Issues (review comments) tab + comment-tool draft pin.
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [rawDataOpen, setRawDataOpen] = useState(false);
  const [rawItems, setRawItems] = useState<ReplaceAnnotationsItem[]>([]);
  // Canvas right-click menu — screen anchor + the object under the cursor.
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  // Drag the divider to resize the right sidebar. Dragging left widens it; the
  // width is clamped and persisted to localStorage on release.
  const {width: sidebarWidth, startResize: handleSidebarResizeStart} =
    useResizableSidebar({
      storageKey: SIDEBAR_WIDTH_STORAGE_KEY,
      min: SIDEBAR_MIN_WIDTH,
      max: SIDEBAR_MAX_WIDTH,
      defaultWidth: SIDEBAR_DEFAULT_WIDTH,
    });
  // 오브젝트 탭의 하단 속성 패널 높이(%). 리렌더로 초기값이 흔들리면 안 되므로
  // 마운트 시점에 고정하고, 드래그 중에는 ref만 갱신했다가 손을 뗄 때 저장한다.
  // Quick "add class" flow triggered by clicking a tool that has no class for
  // its geometry. pendingClassTool is the tool to keep on success; previousTool
  // is restored on cancel.
  const [classDialogOpen, setClassDialogOpen] = useState(false);
  const [pendingClassTool, setPendingClassTool] = useState<EditorTool | null>(null);
  const [previousTool, setPreviousTool] = useState<EditorTool>('select');
  const [quickClassForm, setQuickClassForm] = useState<QuickClassForm>(
    DEFAULT_QUICK_CLASS_FORM
  );
  // Class create/edit dialog driven by the Classes tab (separate from the
  // tool-triggered quick-add flow above).
  const [classEditorOpen, setClassEditorOpen] = useState(false);
  const [classEditorMode, setClassEditorMode] = useState<'create' | 'edit'>('create');
  const [editingClass, setEditingClass] = useState<ClassDef | null>(null);
  const [classEditorForm, setClassEditorForm] = useState<QuickClassForm>(
    DEFAULT_QUICK_CLASS_FORM
  );
  // Tag-definition (tag meta) create/edit dialog driven by the Tags tab.
  const [tagMetaOpen, setTagMetaOpen] = useState(false);
  const [tagMetaMode, setTagMetaMode] = useState<'create' | 'edit'>('create');
  const [editingTagMeta, setEditingTagMeta] = useState<TagMeta | null>(null);

  const {data: sample} = useSample(sampleId);
  const {data: serverAnnotations} = useAnnotations(sampleId);
  const {data: siblingSamples} = useSiblingSamples(sample?.dataset_id ?? undefined);
  // Classes and tags are scoped to the dataset, not the project.
  const {data: classRows} = useClasses(sample?.dataset_id ?? undefined);
  const classes = useMemo(() => (classRows ?? []).filter(isEditorClass), [classRows]);
  // Keypoint skeleton presets are project-scoped (offered in the quick-add flow).
  const {data: keypointPresets} = useKeypointPresets(projectId ?? undefined);
  // host 의 선택 묶음(이슈 · 태그 · 작업 상태). 없는 묶음의 화면은 그리지 않는다.
  const features = useHostFeatures();
  const toolFeatures = useMemo<ToolFeatures>(
    () => ({issues: features.issues}),
    [features.issues]
  );
  const {data: tagMetas = []} = useTagMetas(sample?.dataset_id ?? undefined);
  const {data: sampleTags = []} = useSampleTags(sampleId);
  const currentUserId = useCurrentUserId();
  const {data: issues = []} = useSampleIssues(sampleId);
  const createIssueMutation = useCreateIssue();
  const updateIssueStatusMutation = useUpdateIssueStatus();
  const deleteIssueMutation = useDeleteIssue();
  const replaceMutation = useReplaceAnnotations();
  const updateSampleMutation = useUpdateSampleStatus(sampleId);
  const createClassMutation = useCreateClass();
  const updateClassMutation = useUpdateClass(editingClass?.id);
  const createTagMetaMutation = useCreateTagMeta();
  const updateTagMetaMutation = useUpdateTagMeta(editingTagMeta?.id);
  const upsertSampleTagMutation = useUpsertSampleTag();
  const removeSampleTagMutation = useRemoveSampleTag();

  // Geometries the 2D editor draws, so the class editor only offers shapes
  // valid here (mirrors the dataset class-manager page for image and video).
  const allowedClassGeometries = EDITOR_GEOMETRIES;
  // Asked only while an existing class is open in the editor dialog: its
  // annotations across the dataset decide which geometry changes are allowed.
  const {data: classGeometryUsage} = useClassGeometryUsage(
    sample?.dataset_id,
    classEditorOpen && classEditorMode === 'edit' ? editingClass?.id : undefined
  );
  const classGeometryChoices = useMemo(
    () =>
      editingClass
        ? editableGeometries(
            editingClass.geometry_type,
            classGeometryUsage,
            allowedClassGeometries
          )
        : undefined,
    [editingClass, classGeometryUsage, allowedClassGeometries]
  );

  const {
    activeTool,
    activeClassId,
    stageScale,
    stagePosition,
    imageSize,
    annotations,
    selectedIds,
    drawingState,
    isDirty,
    lastSavedAt,
    setTool,
    setActiveClass,
    setStageScale,
    setStagePosition,
    setImageSize,
    addAnnotation,
    updateAnnotation,
    updateAnnotationsGeometry,
    deleteAnnotations,
    replaceAnnotations,
    reorderAnnotations,
    moveAnnotationsOrder,
    selectAnnotation,
    setSelection,
    clearSelection,
    nudgeSelection,
    toggleVisibility,
    toggleLock,
    setLockMany,
    setHiddenMany,
    duplicateSelection,
    startDrawing,
    updateDrawing,
    endDrawing,
    loadAnnotations,
    markSaved,
    resetEditor,
    zoomIn,
    zoomOut,
    zoomTo,
    fitToScreen,
    copySelection,
    pasteClipboard,
    cloneFromPrevious,
    brushSize,
    showGrid,
    gridSize,
    objectOpacity,
    showLabels,
    showComments,
    showRuler,
    showCrosshair,
    fillMode,
    colorMode,
    setBrushSize,
    setShowGrid,
    setObjectOpacity,
    setShowLabels,
    setShowComments,
    sampleType,
    currentFrame,
    totalFrames,
    fps,
    isPlaying,
    setSampleMeta,
    setCurrentFrame,
    setIsPlaying,
    addKeyframe,
    materializeKeyframe,
    materializeKeyframes,
    mergeIntoTrack,
    assignToTrack,
    detachFromTrack,
  } = useAnnotationEditor();

  // Vertex cleanup. The panel is non-modal and previews as the tolerance moves,
  // so the parameters live here rather than inside it. Declared this early
  // because the keyboard effect lists the opener in its dependencies, and that
  // array is evaluated during render — a later `const` would still be in its
  // temporal dead zone by then.
  const [cleanupIds, setCleanupIds] = useState<string[] | null>(null);
  const [cleanupMode, setCleanupMode] = useState<CleanupMode>('simplify');
  const [cleanupTolerance, setCleanupTolerance] = useState(1.5);
  const [cleanupAngleSnap, setCleanupAngleSnap] = useState<AngleSnap>('off');

  const handleCleanupPolygons = useCallback((ids: string[]) => {
    setCleanupIds(ids.length > 0 ? ids : null);
  }, []);
  // Opening the panel on a freshly converted mask is on by default: the outline
  // is usually already clean at the default tolerance, but the labeler is right
  // there and this is the moment to judge it. Remembered per browser; blocked
  // storage just means the preference does not stick.
  const [cleanupAutoOpen, setCleanupAutoOpen] = useState(() => {
    try {
      return localStorage.getItem('cvp.annotate.cleanupAutoOpen') !== 'off';
    } catch {
      return true;
    }
  });
  const handleCleanupAutoOpenChange = useCallback((value: boolean) => {
    setCleanupAutoOpen(value);
    try {
      localStorage.setItem('cvp.annotate.cleanupAutoOpen', value ? 'on' : 'off');
    } catch {
      // Private mode or blocked site data: keep the session's choice anyway.
    }
  }, []);

  const canUndo = useAnnotationEditor(s => s.annotations.length >= 0);
  const hasClipboard = useAnnotationEditor(s => s.clipboard.length > 0);
  const temporalState = useAnnotationEditor.temporal.getState();

  // Rows whose geometry the 2D editor does not draw. They stay out of the store
  // and go back unchanged on save, since a save replaces the sample's whole
  // annotation set.
  const keptItems = useRef<ReplaceAnnotationsItem[]>([]);
  const loadServerRows = useCallback(
    (rows: readonly AnnotationRow[]) => {
      keptItems.current = rows.filter(row => !isEditableRow(row)).map(keptSaveItem);
      loadAnnotations(rows.filter(isEditableRow));
    },
    [loadAnnotations]
  );

  // Load annotations into editor store — only once per sampleId+server-data refetch.
  const loadedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!serverAnnotations || !sampleId) return;
    const key = `${sampleId}:${serverAnnotations.map(a => a.id).join(',')}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    loadServerRows(serverAnnotations);
  }, [serverAnnotations, sampleId, loadServerRows]);

  // Default active class
  useEffect(() => {
    if (!activeClassId && classes.length > 0) {
      setActiveClass(classes[0].id);
    }
  }, [classes, activeClassId, setActiveClass]);

  // Reset editor on sample change. Also clear loadedKey so the load effect
  // re-runs afterwards — otherwise the guard would treat the already-cleared
  // store as still loaded and skip reloading (notably under StrictMode, whose
  // mount→cleanup→mount cycle wipes the store right after the first load).
  useEffect(() => {
    return () => {
      resetEditor();
      loadedKey.current = null;
      setSelectedIssueId(null);
      setCommentDraft(null);
    };
  }, [sampleId, resetEditor]);

  // Video playback loop — advances currentFrame at real-time fps while
  // isPlaying. Stops automatically at the last frame.
  useEffect(() => {
    if (sampleType !== 'video' || !isPlaying) return;
    let rafId = 0;
    let previous = performance.now();
    const step = () => {
      const now = performance.now();
      const advance = ((now - previous) / 1000) * Math.max(1, fps);
      if (advance >= 1) {
        const next = currentFrame + Math.floor(advance);
        const last = Math.max(0, totalFrames - 1);
        if (next >= last) {
          setCurrentFrame(last);
          setIsPlaying(false);
          return;
        }
        setCurrentFrame(next);
        previous = now;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [
    sampleType,
    isPlaying,
    fps,
    currentFrame,
    totalFrames,
    setCurrentFrame,
    setIsPlaying,
  ]);

  // Prime sample metadata into the editor store (fps, total frames for video).
  // 값이 같으면 다시 넣지 않는다. 넣을 때마다 현재 프레임이 0 으로 돌아간다.
  const loadedSampleId = sample?.id ?? null;
  const isVideoSample = sample?.sample_type === 'video';
  const videoMeta = isVideoSample ? videoMetaOf(sample) : null;
  const videoFrames = videoMeta?.totalFrames ?? 0;
  const videoFps = videoMeta?.fps ?? 30;
  useEffect(() => {
    if (loadedSampleId === null) return;
    setSampleMeta({
      sampleType: isVideoSample ? 'video' : 'image',
      totalFrames: videoFrames,
      fps: videoFps,
    });
  }, [loadedSampleId, isVideoSample, videoFrames, videoFps, setSampleMeta]);

  // Fetch sample content (authenticated) as an object URL for the image/video.
  //
  // `sample` 객체가 아니라 원본을 가리키는 값에만 건다. 상태를 고치면 host 가 샘플을 다시 읽어 새 객체를
  // 주는데(첫 변경이 상태를 "진행 중" 으로 바꾸는 것도 그렇다), 그때마다 URL 을 새로 만들면 동영상이 처음부터
  // 다시 열린다.
  const mediaType =
    sample?.sample_type === 'image' || sample?.sample_type === 'video'
      ? sample.sample_type
      : null;
  const mediaDatasetId = sample?.dataset_id ?? null;
  useEffect(() => {
    if (mediaType === null || loadedSampleId === null || mediaDatasetId === null) {
      setImageBlobUrl(null);
      setVideoBlobUrl(null);
      return;
    }
    const datasetId = mediaDatasetId;
    const id = loadedSampleId;
    let cancelled = false;
    let createdUrl: string | null = null;
    setMediaError(false);
    async function load() {
      // Served from the LRU cache instantly when the neighbour was prefetched.
      const blob = await getSampleContent(datasetId, id).catch(() => null);
      if (cancelled) return;
      if (!blob) {
        setMediaError(true);
        return;
      }
      createdUrl = URL.createObjectURL(blob);
      if (mediaType === 'video') {
        setVideoBlobUrl(createdUrl);
        setImageBlobUrl(null);
      } else {
        setImageBlobUrl(createdUrl);
        setVideoBlobUrl(null);
      }
    }
    void load();
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [mediaType, loadedSampleId, mediaDatasetId, mediaReloadKey, getSampleContent]);

  // Derived save state — no effect needed.
  const saveState: 'clean' | 'dirty' | 'saving' | 'saved' = isSaving
    ? 'saving'
    : isDirty
      ? 'dirty'
      : lastSaveOk
        ? 'saved'
        : 'clean';

  // Visible annotations for video playback. On frames where a tracked object has
  // no keyframe, it still shows so it reads as a continuous object across time:
  //  - rectangles, points, and same-structure polygons/polylines/keypoints are
  //    linearly interpolated between their bounding keyframes;
  //  - anything else (bitmap, or keyframes whose vertex counts differ) holds the
  //    geometry of the nearest earlier keyframe.
  // The synthesized frame is editable — an edit promotes it to a real keyframe
  // (see commitTrackedEdit). Non-tracked annotations pass through only on an
  // exact frame match.
  const visibleAnnotations = useMemo(() => {
    if (sampleType !== 'video') return annotations;
    const exact = annotations.filter(a => (a.frameIndex ?? null) === currentFrame);
    const exactTrackIds = new Set(
      exact.map(a => a.trackId).filter((v): v is string => !!v)
    );
    const byTrack = new Map<string, EditorAnnotation[]>();
    for (const a of annotations) {
      if (
        !a.trackId ||
        exactTrackIds.has(a.trackId) ||
        a.frameIndex === null ||
        a.frameIndex === undefined
      ) {
        continue;
      }
      const list = byTrack.get(a.trackId) ?? [];
      list.push(a);
      byTrack.set(a.trackId, list);
    }
    const synthesized: EditorAnnotation[] = [];
    for (const [trackId, list] of byTrack) {
      const sorted = [...list].sort(
        (a, b) => (a.frameIndex as number) - (b.frameIndex as number)
      );
      const first = sorted[0].frameIndex as number;
      const last = sorted[sorted.length - 1].frameIndex as number;
      // Only fill within the track's keyframe span — outside it the object
      // simply does not exist yet / anymore.
      if (currentFrame < first || currentFrame > last) continue;
      // Hold template = the last keyframe at or before the playhead; it drives
      // class/type and is the fallback when a shape can't be interpolated
      // (bitmap, or two keyframes whose vertex counts differ).
      let template = sorted[0];
      for (let i = sorted.length - 1; i >= 0; i--) {
        if ((sorted[i].frameIndex as number) <= currentFrame) {
          template = sorted[i];
          break;
        }
      }
      const keyframes: Keyframe[] = sorted.map(a => ({
        frame: a.frameIndex as number,
        geometry: a.geometry,
      }));
      const geometry: AnnotationGeometry =
        interpolateGeometry(template.geometryType, currentFrame, keyframes) ??
        template.geometry;
      synthesized.push({
        // Editable placeholder: dragging/resizing it promotes it to a real
        // keyframe via commitTrackedEdit (see handleUpdate*). Locked/hidden
        // tracks stay locked/hidden here so their placeholders match.
        id: `virt_${trackId}_${currentFrame}`,
        serverId: null,
        classId: template.classId,
        geometryType: template.geometryType,
        geometry,
        isLocked: template.isLocked,
        isHidden: template.isHidden,
        frameIndex: currentFrame,
        trackId,
      });
    }
    return [...exact, ...synthesized];
  }, [sampleType, annotations, currentFrame]);

  // Sample navigation
  const siblingIds = useMemo(
    () => siblingSamples?.map(s => s.id) ?? [],
    [siblingSamples]
  );
  const currentIndex = sampleId ? siblingIds.indexOf(sampleId) : -1;
  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < siblingIds.length - 1;
  const position =
    currentIndex >= 0 && siblingIds.length > 0
      ? `${currentIndex + 1} / ${siblingIds.length}`
      : undefined;

  const handleGoPrevious = useCallback(() => {
    if (hasPrevious) {
      onOpenSample(siblingIds[currentIndex - 1]);
    }
  }, [hasPrevious, currentIndex, siblingIds, onOpenSample]);

  const handleGoNext = useCallback(() => {
    if (hasNext) {
      onOpenSample(siblingIds[currentIndex + 1]);
    }
  }, [hasNext, currentIndex, siblingIds, onOpenSample]);

  // Prefetch adjacent samples (metadata, annotations, content) so navigating
  // with [ / ] feels instant — the caches are warm before the route changes.
  useEffect(() => {
    if (!sample || currentIndex < 0) return;
    const datasetId = sample.dataset_id;
    const neighborIds = [
      siblingIds[currentIndex - 1],
      siblingIds[currentIndex + 1],
    ].filter((id): id is string => !!id);
    if (neighborIds.length === 0) return;
    let cancelled = false;
    // 다음 · 이전 샘플의 내용을 미리 받아 둔다. 한 틱 미뤄 지금 화면의 요청이 먼저 나가게 한다.
    void Promise.resolve().then(() => {
      if (cancelled) return;
      for (const id of neighborIds) {
        prefetchNeighbor(datasetId, id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sample, currentIndex, siblingIds, prefetchNeighbor]);

  // Clone every object from the previous sample into the current one
  // (Ctrl/Cmd+Shift+V) — mirrors Supervisely's "duplicate from previous image"
  // for sequential frames.
  const handleCloneFromPrevious = useCallback(async () => {
    if (!hasPrevious) return;
    const prevId = siblingIds[currentIndex - 1];
    if (!prevId) return;
    const data = (await fetchAnnotations(prevId).catch(() => null))?.filter(
      isEditableRow
    );
    if (!data || data.length === 0) return;
    cloneFromPrevious(data);
  }, [hasPrevious, siblingIds, currentIndex, cloneFromPrevious, fetchAnnotations]);

  // Begin drawing an interior ring (hole) on an existing polygon. The canvas
  // polygon handlers route subsequent clicks into the target's `interiors`
  // because drawingState carries `holeTargetId`.
  const handleAddHole = useCallback(
    (polygonId: string, classId: string) => {
      setTool('polygon');
      startDrawing({tool: 'polygon', points: [], classId, holeTargetId: polygonId});
    },
    [setTool, startDrawing]
  );

  // Finalize the in-progress polyline/polygon/keypoint — shared by the Enter key
  // and the tool options bar's "finish" button.
  const handleFinishDrawing = useCallback(() => {
    if (!drawingState) return;
    if (drawingState.tool === 'polyline' && drawingState.points.length >= 2) {
      addAnnotation({
        classId: drawingState.classId,
        geometryType: 'polyline',
        geometry: {
          points: drawingState.points.map(([x, y]) => [x, y] as [number, number]),
        },
      });
      endDrawing();
    } else if (drawingState.tool === 'polygon' && drawingState.points.length >= 3) {
      const ring = drawingState.points.map(([x, y]) => [x, y] as [number, number]);
      if (drawingState.holeTargetId) {
        const target = annotations.find(a => a.id === drawingState.holeTargetId);
        if (target?.geometryType === 'polygon') {
          const tg = target.geometry as PolygonGeometry;
          updateAnnotation(target.id, {
            geometry: {
              exterior: tg.exterior,
              interiors: [...(tg.interiors ?? []), ring],
            },
          });
        }
      } else {
        addAnnotation({
          classId: drawingState.classId,
          geometryType: 'polygon',
          geometry: {exterior: ring},
        });
      }
      endDrawing();
    } else if (drawingState.tool === 'keypoint' && drawingState.points.length >= 1) {
      addAnnotation({
        classId: drawingState.classId,
        geometryType: 'keypoints',
        geometry: {
          nodes: drawingState.points.map(([x, y]) => ({
            x,
            y,
            visibility: 2 as const,
          })),
        },
      });
      endDrawing();
    }
  }, [drawingState, addAnnotation, updateAnnotation, annotations, endDrawing]);

  // Read through a ref so the handler below stays referentially stable — it is
  // handed to the memoized canvas, which must not re-render on every selection
  // change.
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  // Open the canvas right-click menu, selecting the object under the cursor so
  // the menu's actions (lock/hide/delete/…) apply to it.
  const handleCanvasContextMenu = useCallback(
    (info: CanvasContextMenuState) => {
      // Right-clicking an object selects it — but only when it isn't already
      // part of the selection. Otherwise right-clicking one of several selected
      // objects would collapse the selection to that one, putting the actions
      // that operate on a group (merge, batch delete) out of reach.
      if (info.annotationId && !selectedIdsRef.current.includes(info.annotationId)) {
        setSelection([info.annotationId]);
      }
      setContextMenu(info);
    },
    [setSelection]
  );

  // Right-clicking an object row opens the same menu the canvas does. There is
  // no cursor position in the scene, so paste falls back to its stack offset.
  const handleObjectRowContextMenu = useCallback(
    (id: string, e: React.MouseEvent) => {
      handleCanvasContextMenu({x: e.clientX, y: e.clientY, annotationId: id});
    },
    [handleCanvasContextMenu]
  );

  // PowerPoint's Arrange commands, driven from either context menu. Right-click
  // selects the object under the cursor, so the selection is the operand.
  const handleArrange = useCallback(
    (mode: 'front' | 'forward' | 'backward' | 'back') => {
      const ids = selectedIdsRef.current;
      if (ids.length > 0) moveAnnotationsOrder(ids, mode);
    },
    [moveAnnotationsOrder]
  );

  // Comment tool dropped a pin: stash its image-space position (and video frame)
  // until the inline composer is submitted.
  const handlePlaceCommentDraft = useCallback(
    (imageX: number, imageY: number) => {
      // Ignore further clicks while a draft composer is already open, so panning
      // or clicking the canvas doesn't drop a second pin over the pending one.
      setCommentDraft(
        prev =>
          prev ?? {
            x: imageX,
            y: imageY,
            z: null,
            frameIndex: sampleType === 'video' ? currentFrame : null,
          }
      );
    },
    [sampleType, currentFrame]
  );

  const handleSubmitCommentDraft = useCallback(
    (body: string) => {
      if (!sampleId || !commentDraft) return;
      createIssueMutation.mutate(
        {
          sampleId,
          posX: commentDraft.x,
          posY: commentDraft.y,
          posZ: commentDraft.z,
          body,
          frameIndex: commentDraft.frameIndex,
        },
        {
          onSuccess: created => {
            setCommentDraft(null);
            setTool('select');
            setSidebarTab('issues');
            if (created) setSelectedIssueId(created.id);
          },
        }
      );
    },
    [sampleId, commentDraft, createIssueMutation, setTool]
  );

  const handleCancelCommentDraft = useCallback(() => setCommentDraft(null), []);

  // Selecting an issue (from a pin or the list) reveals the Issues tab and, on
  // video, seeks to the frame the pin lives on.
  const handleSelectIssue = useCallback(
    (id: string | null) => {
      setSelectedIssueId(id);
      if (!id) return;
      // A comment pin and an object selection are mutually exclusive.
      clearSelection();
      setSidebarTab('issues');
      const issue = issues.find(i => i.id === id);
      if (issue && sampleType === 'video' && issue.frame_index !== null) {
        setCurrentFrame(issue.frame_index);
      }
    },
    [issues, sampleType, setCurrentFrame, clearSelection]
  );

  // Selecting any object (from the canvas, list, rubber-band, or select-all)
  // drops a lingering comment-pin selection, so only one thing reads as
  // selected.
  useEffect(() => {
    if (selectedIds.length > 0) {
      setSelectedIssueId(null);
    }
  }, [selectedIds]);

  const handleSetIssueStatus = useCallback(
    (id: string, status: IssueStatus) =>
      updateIssueStatusMutation.mutate({issueId: id, status}),
    [updateIssueStatusMutation]
  );

  const handleDeleteIssue = useCallback(
    (id: string) => {
      deleteIssueMutation.mutate({issueId: id});
      setSelectedIssueId(prev => (prev === id ? null : prev));
    },
    [deleteIssueMutation]
  );

  // Classes tab: create / edit a class via the shared ClassEditorDialog.
  const handleOpenCreateClass = useCallback(() => {
    setEditingClass(null);
    setClassEditorMode('create');
    // Pre-select a geometry appropriate to the sample's modality.
    setClassEditorForm({
      ...DEFAULT_QUICK_CLASS_FORM,
      geometryType: DEFAULT_CLASS_GEOMETRY,
    });
    setClassEditorOpen(true);
  }, []);

  const handleOpenEditClass = useCallback((cls: ClassDef) => {
    setEditingClass(cls);
    setClassEditorMode('edit');
    setClassEditorForm({
      name: cls.name,
      color: cls.color,
      geometryType: cls.geometry_type,
      hotkey: cls.hotkey ?? '',
      keypointPresetId: null,
    });
    setClassEditorOpen(true);
  }, []);

  const handleClassEditorSubmit = useCallback(async () => {
    const datasetId = sample?.dataset_id;
    if (!datasetId || !classEditorForm.name.trim()) return;
    const isKeypoint = classEditorForm.geometryType === 'keypoints';
    const preset = isKeypoint
      ? (keypointPresets ?? []).find(p => p.id === classEditorForm.keypointPresetId)
      : undefined;
    const payload = {
      name: classEditorForm.name.trim(),
      color: classEditorForm.color,
      geometryType: classEditorForm.geometryType,
      hotkey: classEditorForm.hotkey.trim() || null,
      ...(preset ? {settings: skeletonSettingsFromPreset(preset)} : {}),
    };
    try {
      if (classEditorMode === 'edit' && editingClass) {
        await updateClassMutation.mutateAsync(payload);
      } else {
        const created = await createClassMutation.mutateAsync({datasetId, ...payload});
        if (created) setActiveClass(created.id);
      }
    } catch (err) {
      // Keep the dialog open so the edit is not lost — e.g. a geometry change
      // the server refused because labels drawn since no longer fit it.
      toast.error(t('classManager.saveError', {message: errorText(err)}));
      return;
    }
    setClassEditorOpen(false);
    setEditingClass(null);
  }, [
    t,
    sample?.dataset_id,
    classEditorForm,
    classEditorMode,
    editingClass,
    keypointPresets,
    updateClassMutation,
    createClassMutation,
    setActiveClass,
    errorText,
  ]);

  // Tags tab: create / edit a tag definition (tag meta).
  const handleOpenCreateTagMeta = useCallback(() => {
    setEditingTagMeta(null);
    setTagMetaMode('create');
    setTagMetaOpen(true);
  }, []);

  const handleOpenEditTagMeta = useCallback((meta: TagMeta) => {
    setEditingTagMeta(meta);
    setTagMetaMode('edit');
    setTagMetaOpen(true);
  }, []);

  const handleTagMetaSubmit = useCallback(
    async (payload: TagMetaPayload) => {
      const datasetId = sample?.dataset_id;
      if (!datasetId) return;
      if (tagMetaMode === 'edit' && editingTagMeta) {
        await updateTagMetaMutation.mutateAsync(payload);
      } else {
        await createTagMetaMutation.mutateAsync({datasetId, ...payload});
      }
      setTagMetaOpen(false);
      setEditingTagMeta(null);
    },
    [
      sample?.dataset_id,
      tagMetaMode,
      editingTagMeta,
      updateTagMetaMutation,
      createTagMetaMutation,
    ]
  );

  const toEditorItem = useCallback(
    (a: EditorAnnotation) => ({
      classId: a.classId,
      geometryType: a.geometryType,
      geometry: a.geometry,
      isLocked: a.isLocked,
      isHidden: a.isHidden,
      frameIndex: a.frameIndex ?? null,
      trackId: a.trackId ?? null,
    }),
    []
  );

  // Assemble the exact item list handleSave persists. Reused by the raw-data
  // preview so it mirrors what would actually be written.
  const collectSaveItems = useCallback(
    (): ReplaceAnnotationsItem[] => [
      ...annotations.map(toEditorItem),
      ...keptItems.current,
    ],
    [annotations, toEditorItem]
  );

  const handleShowRawData = useCallback(() => {
    setRawItems(collectSaveItems());
    setRawDataOpen(true);
  }, [collectSaveItems]);

  // Bake the saved labels into a transparent PNG the sample list can lay over
  // the thumbnail. Image samples only: a video's shapes belong to one frame, so
  // it has no single overlay that means anything. The result reflects the display
  // settings of whoever saved last — inherent to storing a rendered image
  // rather than re-drawing geometry per viewer.
  const overlayMutation = useUploadSampleOverlay();
  const syncOverlay = useCallback(
    async (saved: EditorAnnotation[]) => {
      const datasetId = sample?.dataset_id;
      if (!datasetId || !sampleId || sample?.sample_type !== 'image') return;
      if (imageSize.width <= 0 || imageSize.height <= 0) return;
      try {
        const blob = await renderAnnotationOverlayBlob(saved, {
          imageSize,
          classes,
          objectOpacity,
          fillMode,
          colorMode,
        });
        // A null blob clears any overlay left from a previous save.
        await overlayMutation.mutateAsync({datasetId, sampleId, blob});
      } catch {
        // The overlay is a list-view nicety; a failure here must never surface
        // as a save error, since the labels themselves are already written.
      }
    },
    [
      sample?.dataset_id,
      sample?.sample_type,
      sampleId,
      imageSize,
      classes,
      objectOpacity,
      fillMode,
      colorMode,
      overlayMutation,
    ]
  );

  const handleSave = useCallback(async () => {
    // 잠긴 데이터셋은 Worker 가 423 으로 거절한다. 단축키(Ctrl+S)도 여기서 멈춘다.
    if (!sampleId || !writable) return;
    setIsSaving(true);
    try {
      const items = collectSaveItems();
      const saved = await replaceMutation.mutateAsync({sampleId, items});
      keptItems.current = saved.filter(s => !isEditableRow(s)).map(keptSaveItem);
      const asEditor: EditorAnnotation[] = saved.filter(isEditableRow).map(s => ({
        id: s.id,
        serverId: s.id,
        classId: s.class_id,
        geometryType: s.geometry_type,
        geometry: s.geometry,
        isLocked: s.is_locked,
        isHidden: s.is_hidden,
        frameIndex: s.frame_index,
        trackId: s.track_id,
      }));
      markSaved(Date.now(), asEditor);
      setLastSaveOk(true);
      setSaveError(null);
      // Refresh the sample list's label overlay to match what was just saved.
      // Deliberately not awaited: the labels are already persisted, and the
      // overlay is only a preview, so it must not slow down or fail the save.
      void syncOverlay(asEditor);
    } catch (err) {
      setLastSaveOk(false);
      setSaveError(saveErrorKind(err));
    } finally {
      setIsSaving(false);
    }
  }, [
    sampleId,
    writable,
    collectSaveItems,
    replaceMutation,
    markSaved,
    syncOverlay,
    saveErrorKind,
  ]);

  const handleStatusChange = useCallback(
    (status: SampleStatus) => updateSampleMutation.mutate({status}),
    [updateSampleMutation]
  );

  // Reload the server's annotations into the editor, discarding local edits —
  // the recovery path when a save fails or conflicts with another session.
  const handleReloadAnnotations = useCallback(async () => {
    if (!sampleId) return;
    const data = await fetchAnnotations(sampleId).catch(() => null);
    if (!data) return;
    loadedKey.current = `${sampleId}:${data.map(a => a.id).join(',')}`;
    loadServerRows(data);
    setSaveError(null);
    setLastSaveOk(false);
    void refreshAnnotations(sampleId);
  }, [sampleId, loadServerRows, fetchAnnotations, refreshAnnotations]);

  // Auto-save
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      void handleSave();
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [isDirty, handleSave]);

  // First edit on an untouched sample advances its status to in_progress (once).
  // 작업 상태 묶음이 없으면 상태를 건드리지 않는다.
  const statusBumpedRef = useRef<string | null>(null);
  const hasSampleStatus = features.sampleStatus;
  useEffect(() => {
    if (!hasSampleStatus || !sampleId || !sample) return;
    if (
      isDirty &&
      sample.status === 'unlabeled' &&
      statusBumpedRef.current !== sampleId
    ) {
      statusBumpedRef.current = sampleId;
      updateSampleMutation.mutate({status: 'in_progress'});
    }
  }, [hasSampleStatus, isDirty, sample, sampleId, updateSampleMutation]);

  // Switch tools from the toolbar or keyboard. Picking a geometry tool with no
  // matching class opens the quick add-class flow (geometry locked); otherwise
  // it ensures the active class can draw that tool's shape.
  const handleToolChange = useCallback(
    (tool: EditorTool) => {
      const geom = toolGeometry(tool);
      // select / pan have no geometry — switch directly.
      if (!geom) {
        setTool(tool);
        return;
      }
      const compatible = classes.filter(c => classMatchesGeometry(c, geom));
      if (compatible.length === 0) {
        // No class supports this geometry → prompt to create one with the
        // geometry locked. Remember the current tool to restore on cancel.
        setPreviousTool(activeTool);
        setPendingClassTool(tool);
        setQuickClassForm({...DEFAULT_QUICK_CLASS_FORM, geometryType: geom});
        setClassDialogOpen(true);
        return;
      }
      setTool(tool);
      // Keep the active class only if it can draw this tool's shape.
      if (!compatible.some(c => c.id === activeClassId)) {
        setActiveClass(compatible[0].id);
      }
    },
    [classes, activeClassId, activeTool, setTool, setActiveClass]
  );

  // A classification class carries no shape — picking it labels the sample
  // instead of arming a draw tool. Re-picking a labeled class removes it, and
  // several classification labels may coexist (multi-label is always allowed).
  // Sample-scoped by design: frameIndex stays null even on video.
  const toggleSampleLabel = useCallback(
    (classId: string) => {
      const existing = annotations.find(
        a => a.geometryType === 'classification' && a.classId === classId
      );
      if (existing) {
        deleteAnnotations([existing.id]);
        return;
      }
      addAnnotation({
        classId,
        geometryType: 'classification',
        geometry: {},
        frameIndex: null,
        trackId: null,
      });
    },
    [annotations, addAnnotation, deleteAnnotations]
  );

  // classification classes labeling this sample — drives the Classes panel's
  // checked rows.
  const labeledClassIds = useMemo(
    () =>
      annotations.filter(a => a.geometryType === 'classification').map(a => a.classId),
    [annotations]
  );

  const editorKind = editorKindOf(sample?.sample_type);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isMeta = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (isMeta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) temporalState.redo();
        else temporalState.undo();
        return;
      }
      if (isMeta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (isMeta && e.key.toLowerCase() === 'c') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          copySelection();
        }
        return;
      }
      if (isMeta && e.key.toLowerCase() === 'a') {
        // Select all real objects (skip synthesized video interpolation frames).
        e.preventDefault();
        setSelection(annotations.map(a => a.id));
        return;
      }
      if (isMeta && e.key.toLowerCase() === 'd') {
        // PowerPoint-style duplicate, nudged 10px from the original.
        if (selectedIds.length > 0) {
          e.preventDefault();
          duplicateSelection({x: 10, y: 10});
        }
        return;
      }
      if (isMeta && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        // Ctrl/Cmd+Shift+V clones every object from the previous sample
        // (replaces the old Alt+J); plain Ctrl/Cmd+V pastes the clipboard.
        if (e.shiftKey) void handleCloneFromPrevious();
        else pasteClipboard();
        return;
      }
      if (e.shiftKey && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        setObjectOpacity(Math.min(1, objectOpacity + 0.1));
        return;
      }
      if (e.shiftKey && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        setObjectOpacity(Math.max(0, objectOpacity - 0.1));
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setShowLabels(!showLabels);
        return;
      }
      // Grid toggle moved to Shift+G so plain G can select the polygon tool.
      if (e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setShowGrid(!showGrid);
        return;
      }
      // Comment visibility toggle on Shift+C — plain C selects the comment tool.
      if (toolFeatures.issues && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setShowComments(!showComments);
        return;
      }
      // Vertex cleanup on Shift+S. Ctrl+S saves, so the shape of the chord
      // keeps the two apart.
      if (e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleCleanupPolygons(
          annotations
            .filter(a => selectedIds.includes(a.id) && a.geometryType === 'polygon')
            .map(a => a.id)
        );
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      // PowerPoint-style: arrow keys nudge the selected objects (1px, ×10 with
      // Shift) when the select tool is active with a live selection. Otherwise
      // arrows fall through to video frame navigation below.
      if (
        activeTool === 'select' &&
        selectedIds.length > 0 &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        nudgeSelection(dx, dy);
        return;
      }
      // Tab cycles the selection through the object list (Shift+Tab backwards).
      if (e.key === 'Tab' && annotations.length > 0) {
        e.preventDefault();
        const ids = annotations.map(a => a.id);
        const cur = selectedIds.length
          ? ids.indexOf(selectedIds[selectedIds.length - 1])
          : -1;
        const next = e.shiftKey
          ? cur <= 0
            ? ids.length - 1
            : cur - 1
          : cur === -1 || cur === ids.length - 1
            ? 0
            : cur + 1;
        setSelection([ids[next]]);
        return;
      }
      if (sampleType === 'video' && e.code === 'Space') {
        e.preventDefault();
        setIsPlaying(!isPlaying);
        return;
      }
      if (sampleType === 'video' && e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentFrame(Math.max(0, currentFrame - (e.shiftKey ? 10 : 1)));
        return;
      }
      if (sampleType === 'video' && e.key === 'ArrowRight') {
        e.preventDefault();
        const max = Math.max(0, totalFrames - 1);
        setCurrentFrame(Math.min(max, currentFrame + (e.shiftKey ? 10 : 1)));
        return;
      }
      if (sampleType === 'video' && e.key === 'Home') {
        e.preventDefault();
        setCurrentFrame(0);
        return;
      }
      if (sampleType === 'video' && e.key === 'End') {
        e.preventDefault();
        setCurrentFrame(Math.max(0, totalFrames - 1));
        return;
      }
      // I inserts a keyframe for the single selected object at the playhead;
      // Shift+I removes the keyframe on the current frame of a tracked object.
      // (Plain K is the keypoint tool, so keyframing uses I.)
      if (sampleType === 'video' && (e.key === 'i' || e.key === 'I')) {
        const sel =
          selectedIds.length === 1
            ? annotations.find(a => a.id === selectedIds[0])
            : null;
        if (sel && !sel.isLocked) {
          if (e.shiftKey) {
            if (sel.trackId && sel.frameIndex === currentFrame) {
              e.preventDefault();
              deleteAnnotations([sel.id]);
            }
          } else if (sel.frameIndex !== currentFrame) {
            e.preventDefault();
            addKeyframe(sel.id, currentFrame);
          }
        }
        if (e.defaultPrevented) return;
      }
      // Tool selection is data-driven from the single source of truth
      // (TOOL_DEFS + EDITOR_KIND_TOOLS in constants/annotationTools), so a
      // letter can never pick a tool this editor's toolbar doesn't offer.
      // Modified letters never select tools — Shift+G/L/C are the view
      // toggles handled above.
      const toolForKey =
        !isMeta && !e.altKey && !e.shiftKey && /^[a-z]$/i.test(e.key)
          ? toolForShortcut(editorKind, e.key, toolFeatures)
          : undefined;
      if (toolForKey) {
        e.preventDefault();
        handleToolChange(toolForKey);
      } else if (
        (e.key === '[' || (e.shiftKey && e.code === 'BracketLeft')) &&
        (e.shiftKey || activeTool === 'brush' || activeTool === 'eraser')
      ) {
        // Shift+[ resizes the brush from any tool; plain [ only while
        // painting (a dead key otherwise — sample nav is PageUp/PageDown).
        setBrushSize(brushSize - 2);
      } else if (
        (e.key === ']' || (e.shiftKey && e.code === 'BracketRight')) &&
        (e.shiftKey || activeTool === 'brush' || activeTool === 'eraser')
      ) {
        setBrushSize(brushSize + 2);
      } else if (e.key === 'Enter') {
        if (drawingState?.tool === 'polyline' && drawingState.points.length >= 2) {
          addAnnotation({
            classId: drawingState.classId,
            geometryType: 'polyline',
            geometry: {
              points: drawingState.points.map(([x, y]) => [x, y] as [number, number]),
            },
          });
          endDrawing();
        } else if (
          drawingState?.tool === 'polygon' &&
          drawingState.points.length >= 3
        ) {
          const ring = drawingState.points.map(([x, y]) => [x, y] as [number, number]);
          if (drawingState.holeTargetId) {
            // Finalize an interior ring on the target polygon.
            const target = annotations.find(a => a.id === drawingState.holeTargetId);
            if (target?.geometryType === 'polygon') {
              const tg = target.geometry as PolygonGeometry;
              updateAnnotation(target.id, {
                geometry: {
                  exterior: tg.exterior,
                  interiors: [...(tg.interiors ?? []), ring],
                },
              });
            }
          } else {
            addAnnotation({
              classId: drawingState.classId,
              geometryType: 'polygon',
              geometry: {exterior: ring},
            });
          }
          endDrawing();
        } else if (
          drawingState?.tool === 'keypoint' &&
          drawingState.points.length >= 1
        ) {
          // Finalize keypoints early (free placement or partial template); names
          // from the class skeleton are attached by the canvas on full templates.
          addAnnotation({
            classId: drawingState.classId,
            geometryType: 'keypoints',
            geometry: {
              nodes: drawingState.points.map(([x, y]) => ({
                x,
                y,
                visibility: 2 as const,
              })),
            },
          });
          endDrawing();
        }
      } else if (e.key === 'PageUp') handleGoPrevious();
      else if (e.key === 'PageDown') handleGoNext();
      else if (e.key === 'Escape') {
        // Esc peels back one layer at a time: cancel an in-progress shape, then
        // clear the selection, then (with nothing left) fall back to the select
        // tool so a second Esc on an idle canvas re-arms selecting.
        if (drawingState) endDrawing();
        else if (selectedIds.length > 0) clearSelection();
        else if (activeTool !== 'select') setTool('select');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          deleteAnnotations(selectedIds);
        }
      } else if (e.key >= '0' && e.key <= '9') {
        // Select the class whose configured digit hotkey matches the key —
        // not the Nth class in sort order.
        const cls = classes.find(c => c.hotkey === e.key);
        if (cls) {
          if (cls.geometry_type === 'classification') {
            toggleSampleLabel(cls.id);
          } else {
            setActiveClass(cls.id);
            const geom = drawToolsForGeometry(cls.geometry_type);
            if (geom && !geom.includes(activeTool)) {
              setTool(geom[0]);
            }
          }
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    temporalState,
    setTool,
    handleToolChange,
    handleGoPrevious,
    handleGoNext,
    endDrawing,
    clearSelection,
    selectedIds,
    deleteAnnotations,
    setSelection,
    nudgeSelection,
    duplicateSelection,
    classes,
    setActiveClass,
    toggleSampleLabel,
    handleSave,
    copySelection,
    pasteClipboard,
    handleCloneFromPrevious,
    setObjectOpacity,
    objectOpacity,
    setShowLabels,
    showLabels,
    setShowComments,
    showComments,
    drawingState,
    addAnnotation,
    annotations,
    updateAnnotation,
    handleCleanupPolygons,
    activeTool,
    brushSize,
    setBrushSize,
    setShowGrid,
    showGrid,
    sampleType,
    editorKind,
    toolFeatures,
    currentFrame,
    totalFrames,
    isPlaying,
    setCurrentFrame,
    setIsPlaying,
    addKeyframe,
  ]);

  // Prefer the live viewport rect over the (possibly stale) stageSize state so
  // the very first fit after an image loads uses the real central area.
  const measureStage = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return {width: rect.width, height: rect.height};
    }
    return stageSize;
  }, [stageSize]);

  const handleImageLoad = useCallback(
    (size: {width: number; height: number}) => {
      setImageSize(size);
      fitToScreen(measureStage());
    },
    [setImageSize, fitToScreen, measureStage]
  );

  const handleFitToScreen = useCallback(() => {
    fitToScreen(measureStage());
  }, [fitToScreen, measureStage]);

  // The status bar's zoom picker.
  const handleScaleChange = useCallback(
    (scale: number) => zoomTo(scale, measureStage()),
    [zoomTo, measureStage]
  );

  // Stable handlers — defined before any early return so hook order is fixed.
  // Keeping these referentially stable lets the memoized canvas/panels bail out
  // of re-rendering during the high-frequency drawing/cursor updates.
  const handleSelectFromStage = useCallback(
    (id: string | null, mode: SelectMode) => {
      // Any canvas selection (object or empty-area deselect) also clears a
      // selected comment pin.
      setSelectedIssueId(null);
      if (id === null) clearSelection();
      else selectAnnotation(id, mode);
    },
    [clearSelection, selectAnnotation]
  );
  const handleObjectSelect = useCallback(
    (id: string) => selectAnnotation(id),
    [selectAnnotation]
  );
  // Rubber-band result from the canvas: replace the selection, or (Shift-drag)
  // merge the box's objects into whatever is already selected.
  const handleSelectIds = useCallback(
    (ids: string[], additive: boolean) => {
      setSelection(additive ? Array.from(new Set([...selectedIds, ...ids])) : ids);
    },
    [setSelection, selectedIds]
  );
  const handleAddRectangle = useCallback(
    (geometry: RectangleGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'rectangle', geometry}),
    [addAnnotation]
  );
  const handleAddRotatedRectangle = useCallback(
    (geometry: RectangleGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'rotated_rectangle', geometry}),
    [addAnnotation]
  );
  const handleAddEllipse = useCallback(
    (geometry: EllipseGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'ellipse', geometry}),
    [addAnnotation]
  );
  // Editing a tracked object on a frame with no keyframe of its own targets a
  // synthesized, read-only placeholder (id `virt_<trackId>_<frame>`). Promote it
  // to a real keyframe carrying the edit — the "move it and a keyframe appears"
  // workflow — so labelers never add keyframes by hand. Plain (non-track) edits
  // and edits on an existing keyframe fall through to updateAnnotation unchanged.
  const commitTrackedEdit = useCallback(
    (id: string, geometry: AnnotationGeometry) => {
      const virt = /^virt_(.+)_(\d+)$/.exec(id);
      if (virt) {
        materializeKeyframe({trackId: virt[1], frame: Number(virt[2]), geometry});
        return;
      }
      updateAnnotation(id, {geometry});
    },
    [materializeKeyframe, updateAnnotation]
  );
  // The batch form, for an edit that spans a whole selection (vertex cleanup).
  // Virtual and real ids are split first so the run costs at most two store
  // writes: one per id would stack an undo step each and leave only the last
  // object selected.
  const commitTrackedEdits = useCallback(
    (updates: Array<{id: string; geometry: AnnotationGeometry}>) => {
      const promotions: Array<{
        trackId: string;
        frame: number;
        geometry: AnnotationGeometry;
      }> = [];
      const plain: Array<{id: string; geometry: AnnotationGeometry}> = [];
      for (const {id, geometry} of updates) {
        const virt = /^virt_(.+)_(\d+)$/.exec(id);
        if (virt) {
          promotions.push({trackId: virt[1], frame: Number(virt[2]), geometry});
        } else {
          plain.push({id, geometry});
        }
      }
      if (plain.length > 0) updateAnnotationsGeometry(plain);
      if (promotions.length > 0) materializeKeyframes(promotions);
    },
    [materializeKeyframes, updateAnnotationsGeometry]
  );
  const handleUpdateEllipse = useCallback(
    (id: string, geometry: EllipseGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  const handleAddPolygon = useCallback(
    (geometry: PolygonGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'polygon', geometry}),
    [addAnnotation]
  );
  const handleAddPolyline = useCallback(
    (geometry: PolylineGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'polyline', geometry}),
    [addAnnotation]
  );
  const handleAddPoint = useCallback(
    (geometry: PointGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'point', geometry}),
    [addAnnotation]
  );
  const handleAddKeypoints = useCallback(
    (geometry: KeypointsGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'keypoints', geometry}),
    [addAnnotation]
  );
  const handleUpdateKeypoints = useCallback(
    (id: string, geometry: KeypointsGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  const handleAddBitmap = useCallback(
    (geometry: BitmapGeometry, classId: string) =>
      addAnnotation({classId, geometryType: 'bitmap', geometry}),
    [addAnnotation]
  );

  // Geometry conversions (right-click menu). Changing an object's geometry also
  // has to change its class, since a class is bound to one geometry: reuse the
  // source class when it already accepts the target geometry (or is the 'any'
  // wildcard), else prefer a same-named class, else any class that fits.
  // Without one there is nothing valid to assign, so the conversion is refused
  // rather than silently producing an object the dataset's schema rejects.
  const findClassForGeometry = useCallback(
    (geom: GeometryType, sourceClassId: string): ClassDef | null => {
      const source = classes.find(c => c.id === sourceClassId);
      if (source && classMatchesGeometry(source, geom)) return source;
      const candidates = classes.filter(c => classMatchesGeometry(c, geom));
      return candidates.find(c => c.name === source?.name) ?? candidates[0] ?? null;
    },
    [classes]
  );

  const handleMergeMasks = useCallback(
    (ids: string[]) => {
      const targets = annotations.filter(
        a => ids.includes(a.id) && a.geometryType === 'bitmap' && !a.isLocked
      );
      if (targets.length < 2) return;
      const merged = mergeBitmapGeometries(
        targets.map(a => a.geometry as BitmapGeometry)
      );
      if (!merged) {
        toast.error(t('annotate.convert.empty'));
        return;
      }
      // The merged object inherits the first mask's class — with a mixed-class
      // selection that is a real choice, so say which one won.
      const classId = targets[0].classId;
      const mixed = targets.some(a => a.classId !== classId);
      // Removing the sources and adding the result together is one edit, so
      // undoing a merge takes one Ctrl+Z rather than two.
      replaceAnnotations(
        targets.map(a => a.id),
        [{classId, geometryType: 'bitmap', geometry: merged}]
      );
      const className = classes.find(c => c.id === classId)?.name ?? '';
      toast.success(
        mixed
          ? t('annotate.convert.mergedMixed', {count: targets.length, class: className})
          : t('annotate.convert.merged', {count: targets.length})
      );
    },
    [annotations, classes, replaceAnnotations, t]
  );

  const handleMaskToPolygon = useCallback(
    (ids: string[]) => {
      const targets = annotations.filter(
        a => ids.includes(a.id) && a.geometryType === 'bitmap' && !a.isLocked
      );
      if (targets.length === 0) return;
      const cls = findClassForGeometry('polygon', targets[0].classId);
      if (!cls) {
        toast.error(t('annotate.convert.noClass'));
        return;
      }
      // A mask with disconnected blobs can't be one polygon (a polygon has a
      // single exterior ring), so each blob becomes its own object.
      const polys = targets.flatMap(a =>
        bitmapGeometryToPolygons(a.geometry as BitmapGeometry)
      );
      if (polys.length === 0) {
        toast.error(t('annotate.convert.empty'));
        return;
      }
      // One edit for the whole conversion: the sources go and the polygons
      // arrive in the same store write, and the new objects become the
      // selection without a second call.
      const newIds = replaceAnnotations(
        targets.map(a => a.id),
        polys.map(geometry => ({
          classId: cls.id,
          geometryType: 'polygon' as const,
          geometry,
        }))
      );
      toast.success(t('annotate.convert.toPolygon', {count: newIds.length}));
      if (cleanupAutoOpen) setCleanupIds(newIds);
    },
    [annotations, cleanupAutoOpen, findClassForGeometry, replaceAnnotations, t]
  );

  const handlePolygonToMask = useCallback(
    (ids: string[]) => {
      const targets = annotations.filter(
        a => ids.includes(a.id) && a.geometryType === 'polygon' && !a.isLocked
      );
      if (targets.length === 0) return;
      const cls = findClassForGeometry('bitmap', targets[0].classId);
      if (!cls) {
        toast.error(t('annotate.convert.noClass'));
        return;
      }
      // Each polygon rasterizes on its own; a polygon whose fill is empty is
      // dropped rather than sinking the whole batch.
      const masks = targets.flatMap(a => {
        const geometry = polygonToBitmapGeometry(
          a.geometry as PolygonGeometry,
          imageSize.width > 0 && imageSize.height > 0 ? imageSize : undefined
        );
        return geometry ? [{id: a.id, geometry}] : [];
      });
      if (masks.length === 0) {
        toast.error(t('annotate.convert.empty'));
        return;
      }
      const newIds = replaceAnnotations(
        masks.map(m => m.id),
        masks.map(({geometry}) => ({
          classId: cls.id,
          geometryType: 'bitmap' as const,
          geometry,
        }))
      );
      toast.success(t('annotate.convert.toMask', {count: newIds.length}));
    },
    [annotations, findClassForGeometry, replaceAnnotations, imageSize, t]
  );
  // Targets are re-read from the store every render, so locking or deleting an
  // object while the panel is open simply drops it out of the run.
  const cleanupTargets = useMemo(
    () =>
      cleanupIds
        ? annotations.filter(
            a =>
              cleanupIds.includes(a.id) && a.geometryType === 'polygon' && !a.isLocked
          )
        : [],
    [annotations, cleanupIds]
  );

  const cleanupResults = useMemo(() => {
    if (cleanupTargets.length === 0) return null;
    const items = cleanupTargets.map(a => ({
      id: a.id,
      classId: a.classId,
      ...cleanupPolygon(a.geometry as PolygonGeometry, {
        mode: cleanupMode,
        tolerance: cleanupTolerance,
        angleSnap: cleanupAngleSnap,
      }),
    }));
    const stats = items.reduce<CleanupStats>(
      (acc, item) => ({
        before: acc.before + item.stats.before,
        after: acc.after + item.stats.after,
        fellBack: acc.fellBack || item.stats.fellBack,
      }),
      {before: 0, after: 0, fellBack: false}
    );
    return {items, stats};
  }, [cleanupAngleSnap, cleanupMode, cleanupTargets, cleanupTolerance]);

  const cleanupPreviews = useMemo<PolygonCleanupPreview[]>(() => {
    if (!cleanupResults) return [];
    const colorById = new Map(classes.map(c => [c.id, c.color] as const));
    return cleanupResults.items.map(item => ({
      id: item.id,
      geometry: item.geometry,
      color: colorById.get(item.classId) ?? '#38bdf8',
    }));
  }, [classes, cleanupResults]);

  const handleApplyCleanup = useCallback(() => {
    if (!cleanupResults) return;
    commitTrackedEdits(
      cleanupResults.items.map(item => ({id: item.id, geometry: item.geometry}))
    );
    toast.success(t('annotate.cleanup.applied', {count: cleanupResults.items.length}));
    setCleanupIds(null);
  }, [cleanupResults, commitTrackedEdits, t]);

  const handleUpdateBitmap = useCallback(
    (id: string, geometry: BitmapGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  const handleUpdateRectangle = useCallback(
    (id: string, geometry: RectangleGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  const handleUpdatePolygon = useCallback(
    (id: string, geometry: PolygonGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  const handleUpdatePolyline = useCallback(
    (id: string, geometry: PolylineGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  const handleUpdatePoint = useCallback(
    (id: string, geometry: PointGeometry) => commitTrackedEdit(id, geometry),
    [commitTrackedEdit]
  );
  // Picking a class auto-selects a matching draw tool (even from select/pan) so
  // choosing a class immediately arms the right tool for its geometry. Kept as-is
  // when the current tool can already draw that geometry.
  const handleActiveClassChange = useCallback(
    (classId: string) => {
      const geometryType = classes.find(c => c.id === classId)?.geometry_type;
      // Classification classes label the sample; the active class and tool stay
      // put so an in-progress drawing flow isn't disturbed.
      if (geometryType === 'classification') {
        toggleSampleLabel(classId);
        return;
      }
      setActiveClass(classId);
      const geom = drawToolsForGeometry(geometryType);
      if (geom && !geom.includes(activeTool)) {
        setTool(geom[0]);
      }
    },
    [setActiveClass, classes, activeTool, setTool, toggleSampleLabel]
  );

  // Classes each drawing tool can paint with, for the toolbar's right-click
  // class menu. Tools without a geometry (select/pan/comment) and tools with no
  // compatible class get no menu.
  const toolClassOptions = useMemo(() => {
    const map: Partial<Record<EditorTool, ToolClassOption[]>> = {};
    for (const tool of kindTools(editorKindOf(sample?.sample_type), toolFeatures)) {
      const geom = toolGeometry(tool);
      if (!geom) {
        continue;
      }
      const compatible = classes.filter(c => classMatchesGeometry(c, geom));
      if (compatible.length === 0) {
        continue;
      }
      map[tool] = compatible.map(c => ({
        id: c.id,
        name: c.name,
        color: c.color,
        hotkey: c.hotkey,
      }));
    }
    return map;
  }, [classes, sample?.sample_type, toolFeatures]);

  // Right-click class pick on a tool button: arm that class and switch to the
  // tool in one gesture.
  const handleToolClassSelect = useCallback(
    (tool: EditorTool, classId: string) => {
      setActiveClass(classId);
      setTool(tool);
    },
    [setActiveClass, setTool]
  );

  // Geometry tools with no class for their shape — rendered dimmed; clicking one
  // opens the quick add-class flow above.
  const unconfiguredTools = useMemo<EditorTool[]>(() => {
    return kindTools(editorKindOf(sample?.sample_type), toolFeatures).filter(tool => {
      const geom = toolGeometry(tool);
      return geom !== null && !classes.some(c => classMatchesGeometry(c, geom));
    });
  }, [classes, sample?.sample_type, toolFeatures]);

  const handleQuickClassSubmit = useCallback(async () => {
    const datasetId = sample?.dataset_id;
    if (!datasetId || !quickClassForm.name.trim()) return;
    const isKeypoint = quickClassForm.geometryType === 'keypoints';
    const preset = isKeypoint
      ? (keypointPresets ?? []).find(p => p.id === quickClassForm.keypointPresetId)
      : undefined;
    const created = await createClassMutation.mutateAsync({
      datasetId,
      name: quickClassForm.name.trim(),
      color: quickClassForm.color,
      geometryType: quickClassForm.geometryType,
      hotkey: quickClassForm.hotkey.trim() || null,
      ...(preset ? {settings: skeletonSettingsFromPreset(preset)} : {}),
    });
    // Success: keep the tool that triggered the dialog and make the new class
    // active. Programmatic close does not fire onOpenChange, so no revert runs.
    const tool = pendingClassTool;
    setPendingClassTool(null);
    setClassDialogOpen(false);
    if (created) setActiveClass(created.id);
    if (tool) setTool(tool);
  }, [
    sample?.dataset_id,
    quickClassForm,
    keypointPresets,
    createClassMutation,
    pendingClassTool,
    setActiveClass,
    setTool,
  ]);

  const handleClassDialogOpenChange = useCallback(
    (open: boolean) => {
      setClassDialogOpen(open);
      // User dismissed (Esc/overlay/Cancel) without creating — restore the tool.
      if (!open && pendingClassTool) {
        setTool(previousTool);
        setPendingClassTool(null);
      }
    },
    [pendingClassTool, previousTool, setTool]
  );

  const handleAddKeyframe = useCallback(
    (id: string) => addKeyframe(id, currentFrame),
    [addKeyframe, currentFrame]
  );
  // Removing a keyframe is just deleting that frame's annotation; if it was the
  // track's only keyframe the object disappears, matching its timeline row.
  const handleRemoveKeyframe = useCallback(
    (id: string) => deleteAnnotations([id]),
    [deleteAnnotations]
  );
  // Merge the current multi-selection into one track (Phase 2 §post-hoc merge).
  const handleMergeTrack = useCallback(
    (ids: string[]) => {
      const res = mergeIntoTrack(ids);
      if (res.ok) {
        toast.success(t('annotate.track.merged', {count: ids.length}));
      } else {
        toast.error(t(`annotate.track.mergeError.${res.reason}`));
      }
    },
    [mergeIntoTrack, t]
  );
  const handleDetachTrack = useCallback(
    (ids: string[]) => {
      detachFromTrack(ids);
      toast.success(t('annotate.track.detached', {count: ids.length}));
    },
    [detachFromTrack, t]
  );
  // Attach the selected object to an existing track ("append to track").
  const handleAssignTrack = useCallback(
    (id: string, trackId: string) => {
      const res = assignToTrack(id, trackId);
      if (res.ok) {
        toast.success(t('annotate.track.assigned'));
      } else {
        toast.error(t(`annotate.track.assignError.${res.reason}`));
      }
    },
    [assignToTrack, t]
  );
  const handleToggleGrid = useCallback(
    () => setShowGrid(!showGrid),
    [setShowGrid, showGrid]
  );
  const handleUndo = useCallback(
    () => useAnnotationEditor.temporal.getState().undo(),
    []
  );
  const handleRedo = useCallback(
    () => useAnnotationEditor.temporal.getState().redo(),
    []
  );
  const handleVideoLoaded = useCallback(
    (meta: {totalFrames: number; fps: number}) =>
      setSampleMeta({
        sampleType: 'video',
        totalFrames: meta.totalFrames,
        fps: meta.fps,
      }),
    [setSampleMeta]
  );

  const handleSampleTagAdd = useCallback(
    (tagMetaId: string, value: string | null) => {
      if (!sampleId) return;
      void upsertSampleTagMutation.mutateAsync({sampleId, tagMetaId, value});
    },
    [sampleId, upsertSampleTagMutation]
  );
  const handleSampleTagRemove = useCallback(
    (id: string) => {
      void removeSampleTagMutation.mutateAsync(id);
    },
    [removeSampleTagMutation]
  );
  const handleSampleTagValue = useCallback(
    (id: string, value: string | null) => {
      const existing = sampleTags.find(tg => tg.id === id);
      if (!existing || !sampleId) return;
      void upsertSampleTagMutation.mutateAsync({
        sampleId,
        tagMetaId: existing.tag_meta_id,
        value,
        frameIndex: existing.frame_index,
        frameEnd: existing.frame_end,
      });
    },
    [sampleId, sampleTags, upsertSampleTagMutation]
  );
  const handleSampleTagRange = useCallback(
    (id: string, frameIndex: number | null, frameEnd: number | null) => {
      const existing = sampleTags.find(tg => tg.id === id);
      if (!existing || !sampleId) return;
      void upsertSampleTagMutation.mutateAsync({
        sampleId,
        tagMetaId: existing.tag_meta_id,
        value: existing.value,
        frameIndex,
        frameEnd,
      });
    },
    [sampleId, sampleTags, upsertSampleTagMutation]
  );
  // 오브젝트 행의 접이식(chevron) 영역에 들어가는 인라인 속성 에디터. 어느 행이든
  // 펼칠 수 있도록 선택 상태가 아니라 행의 어노테이션을 직접 받는다.
  const renderObjectProperties = useCallback(
    (ann: EditorAnnotation) => (
      <ObjectProperties
        annotation={ann}
        annotations={annotations}
        classes={classes}
        onChangeClass={(id, classId) => updateAnnotation(id, {classId})}
        onUpdateRectangle={handleUpdateRectangle}
        onUpdateEllipse={handleUpdateEllipse}
        onUpdatePoint={handleUpdatePoint}
        onUpdatePolygon={handleUpdatePolygon}
        onUpdatePolyline={handleUpdatePolyline}
        onUpdateKeypoints={handleUpdateKeypoints}
        isVideo={sampleType === 'video'}
        currentFrame={currentFrame}
        onAddKeyframe={handleAddKeyframe}
        onRemoveKeyframe={handleRemoveKeyframe}
        onAssignTrack={handleAssignTrack}
        onDetachTrack={handleDetachTrack}
        tagsSection={
          features.tags ? (
            <AnnotationObjectTags
              serverAnnotationId={ann.serverId ?? null}
              tagMetas={tagMetas}
            />
          ) : undefined
        }
      />
    ),
    [
      annotations,
      classes,
      updateAnnotation,
      handleUpdateRectangle,
      handleUpdateEllipse,
      handleUpdatePoint,
      handleUpdatePolygon,
      handleUpdatePolyline,
      handleUpdateKeypoints,
      sampleType,
      currentFrame,
      handleAddKeyframe,
      handleRemoveKeyframe,
      handleAssignTrack,
      handleDetachTrack,
      features.tags,
      tagMetas,
    ]
  );

  const sampleAppliedTags = useMemo(
    () =>
      sampleTags.map(tg => ({
        id: tg.id,
        tag_meta_id: tg.tag_meta_id,
        value: tg.value,
        frame_index: tg.frame_index,
        frame_end: tg.frame_end,
      })),
    [sampleTags]
  );

  // 앱이 샘플을 불러오고 데이터셋 · 종류를 맞춘 뒤에 그린다(불러오는 중 · 없는 샘플 · 주소 바로잡기 ·
  // 지원하지 않는 종류 안내는 앱의 route 가 한다).
  if (
    !sample ||
    sample.dataset_id !== datasetId ||
    (sample.sample_type !== 'image' && sample.sample_type !== 'video')
  ) {
    return null;
  }

  // Show a spinner while the media is still downloading (no object URL yet) or
  // has not decoded yet (imageSize is set from onImageLoad/onVideoLoaded after
  // decode).
  const isMediaLoading =
    !(sample.sample_type === 'video' ? videoBlobUrl : imageBlobUrl) ||
    imageSize.width === 0 ||
    imageSize.height === 0;

  const saveStatus =
    saveState === 'saving'
      ? t('annotate.status.saving')
      : isDirty
        ? t('annotate.status.pending')
        : lastSavedAt
          ? t('annotate.status.saved', {time: formatTime(lastSavedAt)})
          : undefined;

  const singleSelectedAnnotation =
    activeTool === 'select' && selectedIds.length === 1
      ? (annotations.find(a => a.id === selectedIds[0]) ?? null)
      : null;

  // Per-vertex editing (move/add/remove point) is live when the select tool has
  // a single editable polygon/polyline selected — drives the hint overlay.
  const vertexEditing =
    !!singleSelectedAnnotation &&
    !singleSelectedAnnotation.isLocked &&
    !singleSelectedAnnotation.isHidden &&
    (singleSelectedAnnotation.geometryType === 'polygon' ||
      singleSelectedAnnotation.geometryType === 'polyline');

  // Joint editing (move joint / move skeleton / toggle joint) is live when the
  // select tool has a single editable keypoints annotation selected.
  const keypointEditing =
    !!singleSelectedAnnotation &&
    !singleSelectedAnnotation.isLocked &&
    !singleSelectedAnnotation.isHidden &&
    singleSelectedAnnotation.geometryType === 'keypoints';

  const objectsPanelNode = (
    <ObjectsPanel
      annotations={annotations}
      classes={classes}
      selectedIds={selectedIds}
      onSelectionChange={setSelection}
      onSetLock={setLockMany}
      onSetHidden={setHiddenMany}
      onDeleteMany={deleteAnnotations}
      onMergeTrack={handleMergeTrack}
      onDetachTrack={handleDetachTrack}
      renderObjectProperties={renderObjectProperties}
      onReorder={reorderAnnotations}
      onRowContextMenu={handleObjectRowContextMenu}
      isVideo={sampleType === 'video'}
      currentFrame={currentFrame}
      onSeekFrame={setCurrentFrame}
    />
  );

  // 샘플 단위 속성(태그). 태그 탭에 들어간다.
  const tagsPanelNode = (
    <TagsPanel
      title={t('annotate.tags.sampleTitle')}
      tagMetas={tagMetas}
      appliedTags={sampleAppliedTags}
      availableScope="sample"
      onAdd={handleSampleTagAdd}
      onRemove={handleSampleTagRemove}
      onValueChange={handleSampleTagValue}
      onRangeChange={handleSampleTagRange}
      showFrameRange={sampleType === 'video'}
      onCreateTagMeta={handleOpenCreateTagMeta}
      onEditTagMeta={handleOpenEditTagMeta}
    />
  );

  return (
    // 라우트 레이아웃 프레임의 fill 본문 — 남은 높이를 정확히 받는다. 샘플 이름은 프레임의
    // 제목 줄에도 있지만, 표시 모드 '전체'에서는 breadcrumb 가 숨으므로 샘플 목록으로
    // 돌아가는 단추는 편집 도구 줄(`EditorHeader`, 본문 첫 줄)이 든다.
    <>
      <div
        className="flex min-h-0 w-full flex-1 flex-col overflow-hidden border-t border-border bg-background"
        data-testid="annotate-root"
      >
        <EditorHeader
          saveState={saveState}
          canUndo={canUndo && temporalState.pastStates.length > 0}
          canRedo={temporalState.futureStates.length > 0}
          hasPrevious={hasPrevious}
          hasNext={hasNext}
          position={position}
          samples={siblingSamples}
          currentIndex={currentIndex}
          datasetId={sample?.dataset_id}
          onSelectSample={onOpenSample}
          onBack={onBack}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSave={handleSave}
          saveDisabled={!writable}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onFitToScreen={handleFitToScreen}
          onPrevious={handleGoPrevious}
          onNext={handleGoNext}
          showGrid={showGrid}
          onToggleGrid={handleToggleGrid}
          isVideo={sampleType === 'video'}
          currentFrame={currentFrame}
          totalFrames={totalFrames}
          fps={fps}
          onFrameChange={setCurrentFrame}
          status={features.sampleStatus ? sample.status : undefined}
          onStatusChange={features.sampleStatus ? handleStatusChange : undefined}
          onShowShortcuts={() => setShortcutsOpen(true)}
          onShowRawData={handleShowRawData}
          onCloneFromPrevious={hasPrevious ? handleCloneFromPrevious : undefined}
        />
        {saveError && (
          <div className="flex items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
            <span>
              {saveError === 'conflict'
                ? t('annotate.conflict.message')
                : saveError === 'locked'
                  ? t('datasetLock.editorSaveRejected')
                  : t('annotate.saveFailed')}
            </span>
            <button
              type="button"
              className="font-medium underline"
              onClick={() => void handleReloadAnnotations()}
            >
              {t('annotate.conflict.reload')}
            </button>
          </div>
        )}
        <EditorLockBanner reason={lockReason} />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <ToolSidebar
            activeTool={activeTool}
            onToolChange={handleToolChange}
            availableTools={[...kindTools(editorKind, toolFeatures)]}
            unconfiguredTools={unconfiguredTools}
            activeClassId={activeClassId}
            toolClassOptions={toolClassOptions}
            onToolClassSelect={handleToolClassSelect}
          />
          <div
            ref={setViewportRef}
            className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
          >
            <CanvasViewport
              imageUrl={imageBlobUrl ?? undefined}
              videoUrl={videoBlobUrl ?? undefined}
              videoCurrentFrame={currentFrame}
              videoFps={fps}
              onVideoLoaded={handleVideoLoaded}
              imageSize={imageSize}
              stageSize={stageSize}
              scale={stageScale}
              position={stagePosition}
              annotations={visibleAnnotations}
              classes={classes}
              selectedIds={selectedIds}
              activeTool={activeTool}
              activeClassId={activeClassId}
              drawingState={drawingState}
              onScaleChange={setStageScale}
              onPositionChange={setStagePosition}
              onImageLoad={handleImageLoad}
              onSelectAnnotation={handleSelectFromStage}
              onSelectIds={handleSelectIds}
              onPlaceComment={handlePlaceCommentDraft}
              onAddRectangle={handleAddRectangle}
              onAddRotatedRectangle={handleAddRotatedRectangle}
              onAddEllipse={handleAddEllipse}
              onUpdateEllipse={handleUpdateEllipse}
              onAddPolygon={handleAddPolygon}
              onAddPolyline={handleAddPolyline}
              onAddPoint={handleAddPoint}
              onAddKeypoints={handleAddKeypoints}
              onUpdateKeypoints={handleUpdateKeypoints}
              onAddBitmap={handleAddBitmap}
              onUpdateRectangle={handleUpdateRectangle}
              onUpdatePolygon={handleUpdatePolygon}
              onUpdatePolyline={handleUpdatePolyline}
              onUpdatePoint={handleUpdatePoint}
              onUpdateBitmap={handleUpdateBitmap}
              onContextMenu={handleCanvasContextMenu}
              onMoveSelection={nudgeSelection}
              brushSize={brushSize}
              showGrid={showGrid}
              gridSize={gridSize}
              objectOpacity={objectOpacity}
              showLabels={showLabels}
              fillMode={fillMode}
              colorMode={colorMode}
              onStartDrawing={startDrawing}
              onUpdateDrawing={updateDrawing}
              onEndDrawing={endDrawing}
              onCursorChange={setCursor}
            />
            {(showRuler || showCrosshair) && (
              <RulerCrosshairOverlay
                scale={stageScale}
                position={stagePosition}
                stageSize={stageSize}
                imageSize={imageSize}
                cursor={cursor}
                showRuler={showRuler}
                showCrosshair={showCrosshair}
              />
            )}
            {features.issues && (
              <IssueMarkersOverlay
                issues={showComments ? issues : []}
                scale={stageScale}
                position={stagePosition}
                sampleType={sampleType}
                currentFrame={currentFrame}
                selectedIssueId={selectedIssueId}
                draft={commentDraft}
                isSubmitting={createIssueMutation.isPending}
                onSelectIssue={handleSelectIssue}
                onSubmitDraft={handleSubmitCommentDraft}
                onCancelDraft={handleCancelCommentDraft}
              />
            )}
            {cleanupIds && (
              <>
                <PolygonCleanupPreviewOverlay
                  previews={cleanupPreviews}
                  scale={stageScale}
                  position={stagePosition}
                />
                <PolygonCleanupPanel
                  mode={cleanupMode}
                  onModeChange={setCleanupMode}
                  tolerance={cleanupTolerance}
                  onToleranceChange={setCleanupTolerance}
                  angleSnap={cleanupAngleSnap}
                  onAngleSnapChange={setCleanupAngleSnap}
                  stats={cleanupResults?.stats ?? null}
                  targetCount={cleanupTargets.length}
                  hasTrackTargets={cleanupTargets.some(a => !!a.trackId)}
                  autoOpen={cleanupAutoOpen}
                  onAutoOpenChange={handleCleanupAutoOpenChange}
                  onApply={handleApplyCleanup}
                  onClose={() => setCleanupIds(null)}
                />
              </>
            )}
            <Minimap
              imageUrl={imageBlobUrl ?? undefined}
              imageSize={imageSize}
              stageSize={stageSize}
              scale={stageScale}
              position={stagePosition}
              onNavigate={setStagePosition}
            />
            {mediaError ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40">
                <div className="flex flex-col items-center gap-3">
                  <AlertCircle className="h-8 w-8 text-white" />
                  <p className="text-sm text-white/80">{t('annotate.mediaError')}</p>
                  <button
                    type="button"
                    className="rounded bg-white/10 px-3 py-1 text-sm text-white hover:bg-white/20"
                    onClick={() => setMediaReloadKey(k => k + 1)}
                  >
                    {t('annotate.mediaRetry')}
                  </button>
                </div>
              </div>
            ) : (
              isMediaLoading && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/40">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-white" />
                    <p className="text-sm text-white/80">{t('annotate.loading')}</p>
                  </div>
                </div>
              )
            )}
            <ToolHintsOverlay
              activeTool={activeTool}
              drawingState={drawingState}
              brushSize={brushSize}
              onBrushSizeChange={setBrushSize}
              onFinishDrawing={handleFinishDrawing}
              onCancelDrawing={endDrawing}
              vertexEditing={vertexEditing}
              keypointEditing={keypointEditing}
            />
          </div>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t('annotate.resizeSidebar')}
            className="w-1 shrink-0 cursor-col-resize bg-border transition-colors hover:bg-primary/40"
            onPointerDown={e => {
              e.preventDefault();
              handleSidebarResizeStart(e.clientX);
            }}
          />
          <aside
            style={{width: sidebarWidth}}
            className="@container/tabs flex shrink-0 flex-col bg-sidebar"
          >
            <Tabs
              value={sidebarTab}
              onValueChange={setSidebarTab}
              className="flex min-h-0 flex-1 flex-col gap-0"
            >
              {/* 사이드바가 좁아지면 라벨과 아이콘을 함께 보여줄 폭이 없다. 컨테이너
                쿼리로 넓을 땐 아이콘+텍스트, 좁으면 텍스트만, 더 좁으면 아이콘만
                남기고(hover 시 title 툴팁) 접근성 이름은 aria-label로 유지한다. */}
              {/* 속성은 오브젝트 탭 하단에 상주하므로 전용 속성 탭이 없다. */}
              <TabsList
                className={cn(
                  'm-2 grid h-9 w-auto',
                  TAB_GRID_COLS[3 + Number(features.tags) + Number(features.issues)]
                )}
              >
                <TabsTrigger
                  value="objects"
                  aria-label={t('annotate.tabs.objects')}
                  title={t('annotate.tabs.objects')}
                  className="min-w-0 gap-1 px-1 text-xs"
                >
                  <Boxes className={TAB_ICON_CLASS} />
                  <span className={TAB_LABEL_CLASS}>{t('annotate.tabs.objects')}</span>
                </TabsTrigger>
                <TabsTrigger
                  value="classes"
                  aria-label={t('annotate.tabs.classes')}
                  title={t('annotate.tabs.classes')}
                  className="min-w-0 gap-1 px-1 text-xs"
                >
                  <Shapes className={TAB_ICON_CLASS} />
                  <span className={TAB_LABEL_CLASS}>{t('annotate.tabs.classes')}</span>
                </TabsTrigger>
                {features.tags && (
                  <TabsTrigger
                    value="tags"
                    aria-label={t('annotate.tabs.tags')}
                    title={t('annotate.tabs.tags')}
                    className="min-w-0 gap-1 px-1 text-xs"
                  >
                    <Tags className={TAB_ICON_CLASS} />
                    <span className={TAB_LABEL_CLASS}>{t('annotate.tabs.tags')}</span>
                  </TabsTrigger>
                )}
                {features.issues && (
                  <TabsTrigger
                    value="issues"
                    aria-label={t('annotate.tabs.issues')}
                    title={t('annotate.tabs.issues')}
                    className="relative min-w-0 gap-1 px-1 text-xs"
                  >
                    <MessagesSquare className={TAB_ICON_CLASS} />
                    <span className={TAB_LABEL_CLASS}>{t('annotate.tabs.issues')}</span>
                    {issues.some(i => i.status === 'open') && (
                      <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                    )}
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value="settings"
                  aria-label={t('annotate.tabs.settings')}
                  title={t('annotate.tabs.settings')}
                  className="min-w-0 gap-1 px-1 text-xs"
                >
                  <Settings2 className={TAB_ICON_CLASS} />
                  <span className={TAB_LABEL_CLASS}>{t('annotate.tabs.settings')}</span>
                </TabsTrigger>
              </TabsList>

              <div className="min-h-0 flex-1 overflow-y-auto">
                <TabsContent value="objects" className="mt-0 flex h-full flex-col">
                  {/* 오브젝트 속성은 별도 패널 없이 각 행의 chevron으로 행 아래에
                    접었다 펼친다. */}
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    {objectsPanelNode}
                  </div>
                </TabsContent>

                <TabsContent value="classes" className="mt-0">
                  <ClassesPanel
                    classes={classes}
                    activeClassId={activeClassId}
                    onActiveClassChange={handleActiveClassChange}
                    onCreateClass={handleOpenCreateClass}
                    onEditClass={handleOpenEditClass}
                    labeledClassIds={labeledClassIds}
                    onToggleLabel={toggleSampleLabel}
                  />
                </TabsContent>

                {features.tags && (
                  <TabsContent value="tags" className="mt-0">
                    {tagsPanelNode}
                  </TabsContent>
                )}

                {features.issues && (
                  <TabsContent value="issues" className="mt-0 h-full">
                    <IssuesPanel
                      issues={issues}
                      selectedIssueId={selectedIssueId}
                      currentUserId={currentUserId}
                      sampleType={sampleType}
                      onSelectIssue={handleSelectIssue}
                      onSetStatus={handleSetIssueStatus}
                      onDeleteIssue={handleDeleteIssue}
                      onSeekFrame={setCurrentFrame}
                    />
                  </TabsContent>
                )}

                <TabsContent value="settings" className="mt-0">
                  <DisplaySettingsPanel showCommentsToggle={features.issues} />
                </TabsContent>
              </div>
            </Tabs>
          </aside>
        </div>
        {sampleType === 'video' && (
          <TimelinePanel
            annotations={annotations}
            classes={classes}
            totalFrames={totalFrames}
            currentFrame={currentFrame}
            fps={fps}
            isPlaying={isPlaying}
            selectedIds={selectedIds}
            onSeek={setCurrentFrame}
            onTogglePlay={() => setIsPlaying(!isPlaying)}
            onSelectObject={handleObjectSelect}
            sampleTags={sampleTags}
            tagMetas={tagMetas}
          />
        )}
        <EditorFooter
          cursor={cursor}
          imageSize={imageSize}
          annotationCount={annotations.length}
          scale={stageScale}
          minScale={STAGE_SCALE_MIN}
          maxScale={STAGE_SCALE_MAX}
          onScaleChange={handleScaleChange}
          onFitToScreen={handleFitToScreen}
          sampleStatus={saveStatus}
        />

        {/* Quick add-class flow: opened when a tool with no matching class is
          clicked. Geometry is locked to the triggering tool's shape. */}
        <ClassEditorDialog
          open={classDialogOpen}
          onOpenChange={handleClassDialogOpenChange}
          mode="create"
          name={quickClassForm.name}
          color={quickClassForm.color}
          geometryType={quickClassForm.geometryType}
          hotkey={quickClassForm.hotkey}
          usedHotkeys={classes.filter(c => c.hotkey).map(c => c.hotkey as string)}
          lockGeometry
          onNameChange={v => setQuickClassForm(prev => ({...prev, name: v}))}
          onColorChange={v => setQuickClassForm(prev => ({...prev, color: v}))}
          onHotkeyChange={v => setQuickClassForm(prev => ({...prev, hotkey: v}))}
          keypointPresets={keypointPresets ?? []}
          selectedPresetId={quickClassForm.keypointPresetId}
          onSelectPreset={id =>
            setQuickClassForm(prev => ({...prev, keypointPresetId: id}))
          }
          onManagePresets={onOpenKeypointPresets}
          onSubmit={() => void handleQuickClassSubmit()}
          isSubmitting={createClassMutation.isPending}
        />

        <CanvasContextMenu
          menu={contextMenu}
          annotations={annotations}
          classes={classes}
          selectedIds={selectedIds}
          hasClipboard={hasClipboard}
          hasObjects={annotations.length > 0}
          hasSelection={selectedIds.length > 0}
          onClose={() => setContextMenu(null)}
          onChangeClass={(id, classId) => updateAnnotation(id, {classId})}
          onToggleLock={toggleLock}
          onToggleVisibility={toggleVisibility}
          onDelete={id => deleteAnnotations([id])}
          onCopy={copySelection}
          onCut={() => {
            copySelection();
            deleteAnnotations(selectedIds);
          }}
          onDuplicate={() => duplicateSelection({x: 10, y: 10})}
          onAddHole={id => {
            const a = annotations.find(x => x.id === id);
            if (a) handleAddHole(id, a.classId);
          }}
          onSelectAll={() => setSelection(annotations.map(a => a.id))}
          onDeselect={clearSelection}
          onMergeMasks={handleMergeMasks}
          onMaskToPolygon={handleMaskToPolygon}
          onPolygonToMask={handlePolygonToMask}
          onCleanupPolygons={handleCleanupPolygons}
          onMergeTrack={sampleType === 'video' ? handleMergeTrack : undefined}
          onDetachTrack={sampleType === 'video' ? handleDetachTrack : undefined}
          // Video stacking is decided by frame, not by list position.
          onArrange={sampleType === 'video' ? undefined : handleArrange}
          onPaste={() => {
            // Paste at the right-click cursor when its image position is known —
            // otherwise fall back to the accumulating stack offset.
            const at =
              contextMenu?.imageX != null && contextMenu.imageY != null
                ? {x: contextMenu.imageX, y: contextMenu.imageY}
                : undefined;
            pasteClipboard(at ? {at} : undefined);
          }}
        />

        {/* Classes tab create/edit. Geometry is editable here (unlike quick-add). */}
        <ClassEditorDialog
          open={classEditorOpen}
          onOpenChange={setClassEditorOpen}
          mode={classEditorMode}
          name={classEditorForm.name}
          color={classEditorForm.color}
          geometryType={classEditorForm.geometryType}
          allowedGeometries={allowedClassGeometries}
          editableGeometries={
            classEditorMode === 'edit' ? classGeometryChoices : undefined
          }
          geometryUsage={classEditorMode === 'edit' ? classGeometryUsage : undefined}
          hotkey={classEditorForm.hotkey}
          usedHotkeys={classes
            .filter(c => c.hotkey && c.id !== editingClass?.id)
            .map(c => c.hotkey as string)}
          onNameChange={v => setClassEditorForm(prev => ({...prev, name: v}))}
          onColorChange={v => setClassEditorForm(prev => ({...prev, color: v}))}
          onGeometryTypeChange={v =>
            setClassEditorForm(prev => ({...prev, geometryType: v}))
          }
          onHotkeyChange={v => setClassEditorForm(prev => ({...prev, hotkey: v}))}
          keypointPresets={keypointPresets ?? []}
          selectedPresetId={classEditorForm.keypointPresetId}
          onSelectPreset={id =>
            setClassEditorForm(prev => ({...prev, keypointPresetId: id}))
          }
          onManagePresets={onOpenKeypointPresets}
          onSubmit={() => void handleClassEditorSubmit()}
          isSubmitting={createClassMutation.isPending || updateClassMutation.isPending}
        />

        {features.tags && (
          <TagMetaEditorDialog
            open={tagMetaOpen}
            onOpenChange={setTagMetaOpen}
            mode={tagMetaMode}
            initial={editingTagMeta}
            onSubmit={handleTagMetaSubmit}
            isSubmitting={
              createTagMetaMutation.isPending || updateTagMetaMutation.isPending
            }
          />
        )}

        <ShortcutsDialog
          open={shortcutsOpen}
          onOpenChange={setShortcutsOpen}
          kind={editorKind}
          features={toolFeatures}
        />
        <RawDataDialog
          open={rawDataOpen}
          onOpenChange={setRawDataOpen}
          sample={sample}
          classes={classes}
          items={rawItems}
        />
      </div>
    </>
  );
}
