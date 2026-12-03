import {memo, useEffect, useLayoutEffect, useRef, useState} from 'react';

import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  CircleDashed,
  ClipboardPaste,
  Combine,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Lock,
  MousePointerSquareDashed,
  PenTool,
  Scissors,
  Spline,
  Split,
  SquareDashedMousePointer,
  Trash2,
  Unlock,
  Waypoints,
} from 'lucide-react';

import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {EditorAnnotation} from '@/store/annotation-editor';
import type {ClassDef} from '@/types/dataset';

export interface CanvasContextMenuState {
  /** Screen-space anchor (clientX/clientY of the right-click). */
  x: number;
  y: number;
  /** Cursor position in image space, used to paste at the cursor. Null when
   *  the pointer position was unavailable. */
  imageX?: number | null;
  imageY?: number | null;
  /** The right-clicked object, or null when the empty canvas was clicked. */
  annotationId: string | null;
}

interface CanvasContextMenuProps {
  menu: CanvasContextMenuState | null;
  annotations: EditorAnnotation[];
  classes: ClassDef[];
  /** Current selection, needed by the actions that work on a group (merge). */
  selectedIds?: string[];
  hasClipboard?: boolean;
  hasObjects?: boolean;
  hasSelection?: boolean;
  onClose: () => void;
  onChangeClass?: (id: string, classId: string) => void;
  onToggleLock?: (id: string) => void;
  onToggleVisibility?: (id: string) => void;
  onDelete?: (id: string) => void;
  onCopy?: () => void;
  onCut?: () => void;
  onDuplicate?: () => void;
  onPaste?: () => void;
  onAddHole?: (id: string) => void;
  onSelectAll?: () => void;
  onDeselect?: () => void;
  /** Union the selected masks into one. */
  onMergeMasks?: (ids: string[]) => void;
  /** Contour each mask into polygon(s). */
  onMaskToPolygon?: (ids: string[]) => void;
  /** Rasterize each polygon into a mask. */
  onPolygonToMask?: (ids: string[]) => void;
  /** Open the vertex cleanup controls for the selected polygons. */
  onCleanupPolygons?: (ids: string[]) => void;
  /** Merge the selection into one track (video). Passed only in video mode. */
  onMergeTrack?: (ids: string[]) => void;
  /** Remove the selection from their tracks (video). Passed only in video mode. */
  onDetachTrack?: (ids: string[]) => void;
  /** PowerPoint-style Arrange: restack the selection within the draw order.
   *  Omit to hide the whole submenu. */
  onArrange?: (mode: 'front' | 'forward' | 'backward' | 'back') => void;
}

function CanvasContextMenu({
  menu,
  annotations,
  classes,
  selectedIds = [],
  hasClipboard = false,
  hasObjects = false,
  hasSelection = false,
  onClose,
  onChangeClass,
  onToggleLock,
  onToggleVisibility,
  onDelete,
  onCopy,
  onCut,
  onDuplicate,
  onPaste,
  onAddHole,
  onSelectAll,
  onDeselect,
  onMergeMasks,
  onMaskToPolygon,
  onPolygonToMask,
  onCleanupPolygons,
  onMergeTrack,
  onDetachTrack,
  onArrange,
}: CanvasContextMenuProps) {
  const {t} = useEditorI18n();
  const menuRef = useRef<HTMLDivElement>(null);
  // Tagged with the menu it was measured for, so a fresh menu never paints for a
  // frame at the previous one's spot.
  const [placed, setPlaced] = useState<{
    for: CanvasContextMenuState;
    left: number;
    top: number;
  } | null>(null);
  const pos = placed?.for === menu ? placed : null;

  // The click point is only a request: a menu opened near the bottom or right
  // edge would spill off-screen, and the canvas fills the viewport so that edge
  // is a normal place to click. Measure the rendered menu, flip it back over the
  // cursor when it doesn't fit, then clamp — flipping alone still overflows when
  // neither side has room. Layout effect, so this lands before the first paint.
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!menu || !el) return;
    const margin = 8;
    const {width, height} = el.getBoundingClientRect();
    const fit = (want: number, size: number, limit: number) => {
      const flipped = want + size + margin > limit ? want - size : want;
      return Math.min(
        Math.max(margin, flipped),
        Math.max(margin, limit - size - margin)
      );
    };
    setPlaced({
      for: menu,
      left: fit(menu.x, width, window.innerWidth),
      top: fit(menu.y, height, window.innerHeight),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu, onClose]);

  if (!menu) return null;
  const target = menu.annotationId
    ? (annotations.find(a => a.id === menu.annotationId) ?? null)
    : null;
  // Right-clicking an object selects it, so target implies a live selection.
  const selectionActive = hasSelection || !!target;

  // Geometry conversions all read the selection, not the right-clicked object.
  // Keying them off the click target hid them whenever the click missed the
  // shape's hit region — an outline-mode polygon has no fill, so a right-click
  // inside it lands on the image and reports no target at all. Right-clicking
  // an object selects it, so the selection is the strictly better signal.
  const idsWithGeometry = (geom: string) =>
    annotations
      .filter(a => selectedIds.includes(a.id) && a.geometryType === geom)
      .map(a => a.id);
  const selectedMaskIds = idsWithGeometry('bitmap');
  const selectedPolygonIds = idsWithGeometry('polygon');
  const canMerge = !!onMergeMasks && selectedMaskIds.length >= 2;
  const canMaskToPolygon = !!onMaskToPolygon && selectedMaskIds.length >= 1;
  const canPolygonToMask = !!onPolygonToMask && selectedPolygonIds.length >= 1;
  const canCleanup = !!onCleanupPolygons && selectedPolygonIds.length >= 1;
  const hasConversions = canMerge || canMaskToPolygon || canPolygonToMask || canCleanup;

  // Track actions (video only — handlers are passed only in video mode). Merge
  // needs 2+ selected objects of a single geometry type; detach needs at least
  // one tracked object selected.
  const selectedAnns = annotations.filter(a => selectedIds.includes(a.id));
  const canMergeTrack =
    !!onMergeTrack &&
    selectedAnns.length >= 2 &&
    selectedAnns.every(a => a.geometryType === selectedAnns[0].geometryType);
  const canDetachTrack = !!onDetachTrack && selectedAnns.some(a => a.trackId);
  const hasTrackActions = canMergeTrack || canDetachTrack;

  // Changing class must stay within the object's geometry: only classes of the
  // same geometry (or the 'any' wildcard) are offered, matching the tool→class
  // rule used while drawing.
  const classOptions = target
    ? classes.filter(
        c => c.geometry_type === target.geometryType || c.geometry_type === 'any'
      )
    : classes;

  const item = (
    key: string,
    label: string,
    icon: React.ReactNode,
    onClick: (() => void) | undefined,
    opts: {danger?: boolean; disabled?: boolean} = {}
  ) => {
    const disabled = opts.disabled || !onClick;
    return (
      <button
        key={key}
        type="button"
        disabled={disabled}
        onClick={() => {
          onClick?.();
          onClose();
        }}
        className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs ${
          disabled
            ? 'cursor-not-allowed opacity-40'
            : opts.danger
              ? 'text-destructive hover:bg-destructive/10'
              : 'hover:bg-accent'
        }`}
      >
        {icon}
        {label}
      </button>
    );
  };

  const divider = (k: string) => <div key={k} className="my-1 h-px bg-border" />;

  return (
    <>
      {/* Full-screen catcher closes the menu on any outside click. */}
      <div
        className="fixed inset-0 z-40"
        onClick={onClose}
        onContextMenu={e => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        ref={menuRef}
        role="menu"
        // Hidden for the one frame it renders at the raw click point, so the
        // measure-then-place pass never shows as a jump.
        className={`fixed z-50 max-h-[calc(100vh-1rem)] w-48 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md ${
          pos ? '' : 'invisible'
        }`}
        style={{left: pos?.left ?? menu.x, top: pos?.top ?? menu.y}}
        data-testid="canvas-context-menu"
      >
        <div className="flex flex-col gap-0.5">
          {target && (
            <>
              <div className="px-2 pb-1 pt-1 text-[10px] font-medium uppercase text-muted-foreground">
                {t('annotate.quickActions.changeClass')}
              </div>
              <ul role="list" className="max-h-40 overflow-auto">
                {classOptions.map(cls => (
                  <li key={cls.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeClass?.(target.id, cls.id);
                        onClose();
                      }}
                      className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent ${
                        cls.id === target.classId ? 'bg-accent font-medium' : ''
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded"
                        style={{backgroundColor: cls.color}}
                      />
                      <span className="truncate">{cls.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {target.geometryType === 'polygon' &&
                onAddHole &&
                item(
                  'hole',
                  t('annotate.quickActions.addHole'),
                  <CircleDashed className="h-3.5 w-3.5" />,
                  () => onAddHole(target.id)
                )}
              {divider('d1')}
            </>
          )}

          {item(
            'copy',
            t('annotate.contextMenu.copy'),
            <Copy className="h-3.5 w-3.5" />,
            onCopy,
            {disabled: !selectionActive}
          )}
          {item(
            'cut',
            t('annotate.contextMenu.cut'),
            <Scissors className="h-3.5 w-3.5" />,
            onCut,
            {disabled: !selectionActive}
          )}
          {item(
            'dup',
            t('annotate.contextMenu.duplicate'),
            <CopyPlus className="h-3.5 w-3.5" />,
            onDuplicate,
            {disabled: !selectionActive}
          )}
          {item(
            'paste',
            t('annotate.contextMenu.paste'),
            <ClipboardPaste className="h-3.5 w-3.5" />,
            onPaste,
            {disabled: !hasClipboard}
          )}

          {hasConversions && (
            <>
              {divider('dconv')}
              {canMerge &&
                item(
                  'merge',
                  t('annotate.contextMenu.mergeMasks', {count: selectedMaskIds.length}),
                  <Combine className="h-3.5 w-3.5" />,
                  () => onMergeMasks?.(selectedMaskIds)
                )}
              {canMaskToPolygon &&
                item(
                  'mask2poly',
                  t('annotate.contextMenu.maskToPolygon'),
                  <Waypoints className="h-3.5 w-3.5" />,
                  () => onMaskToPolygon?.(selectedMaskIds)
                )}
              {canPolygonToMask &&
                item(
                  'poly2mask',
                  t('annotate.contextMenu.polygonToMask'),
                  <PenTool className="h-3.5 w-3.5" />,
                  () => onPolygonToMask?.(selectedPolygonIds)
                )}
              {canCleanup &&
                item(
                  'cleanup',
                  t('annotate.contextMenu.cleanupPoints'),
                  <Spline className="h-3.5 w-3.5" />,
                  () => onCleanupPolygons?.(selectedPolygonIds)
                )}
            </>
          )}

          {hasTrackActions && (
            <>
              {divider('dtrack')}
              {canMergeTrack &&
                item(
                  'track-merge',
                  t('annotate.track.merge'),
                  <Combine className="h-3.5 w-3.5" />,
                  () => onMergeTrack?.(selectedIds)
                )}
              {canDetachTrack &&
                item(
                  'track-detach',
                  t('annotate.track.detach'),
                  <Split className="h-3.5 w-3.5" />,
                  () => onDetachTrack?.(selectedIds)
                )}
            </>
          )}

          {/* Arrange (PowerPoint's Bring Forward / Send Backward family).
              Meaningless with a single object, so it hides below two. */}
          {onArrange && annotations.length >= 2 && (
            <>
              {divider('darrange')}
              <div className="px-2 pb-1 pt-1 text-[10px] font-medium uppercase text-muted-foreground">
                {t('annotate.arrange.title')}
              </div>
              {item(
                'arrange-front',
                t('annotate.arrange.front'),
                <ArrowUpToLine className="h-3.5 w-3.5" />,
                () => onArrange('front'),
                {disabled: !selectionActive}
              )}
              {item(
                'arrange-forward',
                t('annotate.arrange.forward'),
                <ArrowUp className="h-3.5 w-3.5" />,
                () => onArrange('forward'),
                {disabled: !selectionActive}
              )}
              {item(
                'arrange-backward',
                t('annotate.arrange.backward'),
                <ArrowDown className="h-3.5 w-3.5" />,
                () => onArrange('backward'),
                {disabled: !selectionActive}
              )}
              {item(
                'arrange-back',
                t('annotate.arrange.back'),
                <ArrowDownToLine className="h-3.5 w-3.5" />,
                () => onArrange('back'),
                {disabled: !selectionActive}
              )}
            </>
          )}

          {target && (
            <>
              {divider('d2')}
              {onToggleVisibility &&
                item(
                  'vis',
                  target.isHidden
                    ? t('annotate.objects.show')
                    : t('annotate.objects.hide'),
                  target.isHidden ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  ),
                  () => onToggleVisibility(target.id)
                )}
              {onToggleLock &&
                item(
                  'lock',
                  target.isLocked
                    ? t('annotate.objects.unlock')
                    : t('annotate.objects.lock'),
                  target.isLocked ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  ),
                  () => onToggleLock(target.id)
                )}
            </>
          )}

          {item(
            'del',
            t('annotate.objects.delete'),
            <Trash2 className="h-3.5 w-3.5" />,
            target ? () => onDelete?.(target.id) : undefined,
            {danger: true, disabled: !target}
          )}

          {divider('d3')}
          {item(
            'all',
            t('annotate.contextMenu.selectAll'),
            <SquareDashedMousePointer className="h-3.5 w-3.5" />,
            onSelectAll,
            {disabled: !hasObjects}
          )}
          {item(
            'none',
            t('annotate.contextMenu.deselect'),
            <MousePointerSquareDashed className="h-3.5 w-3.5" />,
            onDeselect,
            {disabled: !selectionActive}
          )}
        </div>
      </div>
    </>
  );
}

export default memo(CanvasContextMenu);
