import {memo, useState} from 'react';

import {Ban, Diamond, Eye, EyeOff, Plus, Split, Trash2} from 'lucide-react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cycleVisibility, nodeVisibility} from '@/lib/keypoint-visibility';
import type {EditorAnnotation} from '@/store/annotation-editor';
import type {KeypointVisibility} from '@/types/dataset';
import type {
  ClassDef,
  EllipseGeometry,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
} from '@/types/dataset';

/**
 * Tri-state keypoint visibility control. Clicking
 * cycles visible → occluded → absent. Icon: Eye / EyeOff / Ban.
 */
function VisibilityCycleButton({
  visibility,
  disabled,
  title,
  stateLabel,
  onCycle,
}: {
  visibility: KeypointVisibility;
  disabled?: boolean;
  /** Action hint shown as the tooltip (e.g. "Cycle joint visibility"). */
  title: string;
  /** Current state name, folded into the accessible label for screen readers. */
  stateLabel?: string;
  onCycle: (next: KeypointVisibility) => void;
}) {
  const Icon = visibility === 2 ? Eye : visibility === 1 ? EyeOff : Ban;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-6 w-6 shrink-0"
      disabled={disabled}
      onClick={() => onCycle(cycleVisibility(visibility))}
      aria-label={stateLabel ? `${stateLabel} · ${title}` : title}
      title={title}
    >
      <Icon
        className={
          visibility === 2 ? 'h-3.5 w-3.5' : 'h-3.5 w-3.5 text-muted-foreground'
        }
      />
    </Button>
  );
}

/** i18n key for a joint's current visibility state, indexed by 0/1/2. */
const VIS_STATE_KEYS = [
  'annotate.help.visAbsent',
  'annotate.help.visOccluded',
  'annotate.help.visVisible',
] as const;

interface ObjectPropertiesProps {
  /** The object whose properties are shown — always exactly one. */
  annotation: EditorAnnotation;
  /** Every object on the sample — video track lookups (keyframe counts,
   *  assignable tracks) need the full list. */
  annotations?: EditorAnnotation[];
  classes?: ClassDef[];
  onChangeClass?: (id: string, classId: string) => void;
  onUpdateRectangle?: (id: string, geometry: RectangleGeometry) => void;
  onUpdateEllipse?: (id: string, geometry: EllipseGeometry) => void;
  onUpdatePoint?: (id: string, geometry: PointGeometry) => void;
  onUpdatePolygon?: (id: string, geometry: PolygonGeometry) => void;
  onUpdatePolyline?: (id: string, geometry: PolylineGeometry) => void;
  onUpdateKeypoints?: (id: string, geometry: KeypointsGeometry) => void;
  onAddKeyframe?: (id: string) => void;
  onRemoveKeyframe?: (id: string) => void;
  /** Attach the object to an existing track (video "append to track"). */
  onAssignTrack?: (id: string, trackId: string) => void;
  /** Remove the object from its track (video). */
  onDetachTrack?: (ids: string[]) => void;
  isVideo?: boolean;
  currentFrame?: number;
  /** Object-tags block, already wired to data by the page. Omit to hide it. */
  tagsSection?: React.ReactNode;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

// Fixed row pitch of the virtualized point list: h-7 inputs (28px) + 4px gap.
const POINT_ROW_HEIGHT = 32;
// The list viewport is max-h-56 (224px ≈ 7 rows); overscan keeps scroll smooth.
const POINT_ROWS_VISIBLE = 7;
const POINT_ROWS_OVERSCAN = 4;

/**
 * Editable coordinate list for one ring of a polygon/polyline — a row per vertex
 * with X/Y inputs and a delete button. Shared by the exterior ring and every
 * interior ring (hole) so both stay visually identical.
 *
 * The list is windowed: only the rows inside (and just around) the scroll
 * viewport are mounted. A dense polygon can carry thousands of vertices, and
 * mounting two inputs per vertex made selecting such a polygon stall the UI.
 */
function PointRows({
  points,
  minCount,
  locked,
  xLabel,
  yLabel,
  removeLabel,
  onSetCoord,
  onRemovePoint,
}: {
  points: Array<[number, number]>;
  minCount: number;
  locked?: boolean;
  xLabel: string;
  yLabel: string;
  removeLabel: string;
  onSetCoord: (i: number, axis: 0 | 1, value: number) => void;
  onRemovePoint: (i: number) => void;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const start = Math.max(
    0,
    Math.floor(scrollTop / POINT_ROW_HEIGHT) - POINT_ROWS_OVERSCAN
  );
  const end = Math.min(
    points.length,
    start + POINT_ROWS_VISIBLE + POINT_ROWS_OVERSCAN * 2
  );
  return (
    <div
      role="list"
      className="max-h-56 overflow-y-auto"
      onScroll={e => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div
        className="relative"
        style={{height: Math.max(0, points.length * POINT_ROW_HEIGHT - 4)}}
      >
        {points.slice(start, end).map(([x, y], k) => {
          const i = start + k;
          return (
            <div
              key={i}
              role="listitem"
              className="absolute inset-x-0 flex items-center gap-1"
              style={{top: i * POINT_ROW_HEIGHT}}
            >
              <span className="w-5 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
                {i + 1}
              </span>
              <NumberInput
                spinnerSize="sm"
                wrapperClassName="min-w-0 flex-1"
                value={round(x)}
                step={1}
                disabled={locked}
                onChange={e => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) onSetCoord(i, 0, v);
                }}
                className="h-7 text-xs"
                aria-label={`${xLabel} ${i + 1}`}
              />
              <NumberInput
                spinnerSize="sm"
                wrapperClassName="min-w-0 flex-1"
                value={round(y)}
                step={1}
                disabled={locked}
                onChange={e => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) onSetCoord(i, 1, v);
                }}
                className="h-7 text-xs"
                aria-label={`${yLabel} ${i + 1}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0 text-destructive"
                disabled={locked || points.length <= minCount}
                onClick={() => onRemovePoint(i)}
                aria-label={removeLabel}
                title={removeLabel}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Property editor for one object, rendered inline under its row in the Objects
 * tab (fold/unfold). Unlike the old docked panel it never deals with empty or
 * multi selections — the row it hangs from IS the object.
 */
function ObjectProperties({
  annotation: selected,
  annotations = [],
  classes = [],
  onChangeClass,
  onUpdateRectangle,
  onUpdateEllipse,
  onUpdatePoint,
  onUpdatePolygon,
  onUpdatePolyline,
  onUpdateKeypoints,
  onAddKeyframe,
  onRemoveKeyframe,
  onAssignTrack,
  onDetachTrack,
  isVideo = false,
  currentFrame = 0,
  tagsSection,
}: ObjectPropertiesProps) {
  const {t} = useEditorI18n();

  const renderGeometry = () => {
    if (
      selected.geometryType === 'rectangle' ||
      selected.geometryType === 'rotated_rectangle'
    ) {
      const g = selected.geometry as RectangleGeometry;
      // Only the oriented (rotated) rectangle exposes a rotation input; the plain
      // rectangle stays axis-aligned.
      const isRotated = selected.geometryType === 'rotated_rectangle';
      const handleChange = (patch: Partial<RectangleGeometry>) => {
        onUpdateRectangle?.(selected.id, {...g, ...patch});
      };
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label={t('annotate.properties.x')}
            value={round(g.x)}
            onChange={v => handleChange({x: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.y')}
            value={round(g.y)}
            onChange={v => handleChange({y: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.width')}
            value={round(g.width)}
            min={1}
            onChange={v => handleChange({width: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.height')}
            value={round(g.height)}
            min={1}
            onChange={v => handleChange({height: v})}
            disabled={selected.isLocked}
          />
          {isRotated && (
            <NumberField
              label={t('annotate.properties.rotation')}
              value={round(g.rotation ?? 0)}
              onChange={v => handleChange({rotation: v})}
              disabled={selected.isLocked}
            />
          )}
        </div>
      );
    }

    if (selected.geometryType === 'ellipse') {
      const g = selected.geometry as EllipseGeometry;
      const handleChange = (patch: Partial<EllipseGeometry>) => {
        onUpdateEllipse?.(selected.id, {...g, ...patch});
      };
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label={t('annotate.properties.cx')}
            value={round(g.cx)}
            onChange={v => handleChange({cx: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.cy')}
            value={round(g.cy)}
            onChange={v => handleChange({cy: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.rx')}
            value={round(g.rx)}
            min={1}
            onChange={v => handleChange({rx: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.ry')}
            value={round(g.ry)}
            min={1}
            onChange={v => handleChange({ry: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.rotation')}
            value={round(g.rotation ?? 0)}
            onChange={v => handleChange({rotation: v})}
            disabled={selected.isLocked}
          />
        </div>
      );
    }

    if (selected.geometryType === 'point') {
      const g = selected.geometry as PointGeometry;
      const handleChange = (patch: Partial<PointGeometry>) => {
        onUpdatePoint?.(selected.id, {...g, ...patch});
      };
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label={t('annotate.properties.x')}
            value={round(g.x)}
            onChange={v => handleChange({x: v})}
            disabled={selected.isLocked}
          />
          <NumberField
            label={t('annotate.properties.y')}
            value={round(g.y)}
            onChange={v => handleChange({y: v})}
            disabled={selected.isLocked}
          />
        </div>
      );
    }

    if (selected.geometryType === 'polygon' || selected.geometryType === 'polyline') {
      const isPolygon = selected.geometryType === 'polygon';
      const polygon = isPolygon ? (selected.geometry as PolygonGeometry) : null;
      const points = isPolygon
        ? (selected.geometry as PolygonGeometry).exterior
        : (selected.geometry as PolylineGeometry).points;
      const minCount = isPolygon ? 3 : 2;

      const writePoints = (next: Array<[number, number]>) => {
        if (isPolygon && polygon) {
          onUpdatePolygon?.(selected.id, {...polygon, exterior: next});
        } else {
          onUpdatePolyline?.(selected.id, {points: next});
        }
      };

      const setCoord = (i: number, axis: 0 | 1, value: number) => {
        const next = points.map(
          (p, j) =>
            (j === i ? (axis === 0 ? [value, p[1]] : [p[0], value]) : p) as [
              number,
              number,
            ]
        );
        writePoints(next);
      };

      const removePoint = (i: number) => {
        if (points.length <= minCount) return;
        writePoints(points.filter((_, j) => j !== i));
      };

      const addPoint = () => {
        const last = points[points.length - 1] ?? [0, 0];
        writePoints([...points, [last[0] + 10, last[1] + 10]]);
      };

      // Interior rings model the polygon's holes. They are drawn/created on the
      // canvas (Shift-click, "Add hole"); here we expose them for numeric editing
      // and removal so they are no longer invisible in the properties view.
      const interiors = polygon?.interiors ?? [];

      const writeInteriors = (next: Array<Array<[number, number]>>) => {
        if (!polygon) return;
        onUpdatePolygon?.(selected.id, {
          ...polygon,
          interiors: next.length > 0 ? next : undefined,
        });
      };

      const setHoleCoord = (h: number, i: number, axis: 0 | 1, value: number) => {
        writeInteriors(
          interiors.map((ring, hj) =>
            hj === h
              ? ring.map(
                  (p, j) =>
                    (j === i ? (axis === 0 ? [value, p[1]] : [p[0], value]) : p) as [
                      number,
                      number,
                    ]
                )
              : ring
          )
        );
      };

      const removeHolePoint = (h: number, i: number) => {
        const ring = interiors[h];
        if (!ring || ring.length <= 3) return;
        writeInteriors(
          interiors.map((r, hj) => (hj === h ? r.filter((_, j) => j !== i) : r))
        );
      };

      const addHolePoint = (h: number) => {
        const ring = interiors[h];
        if (!ring) return;
        const last = ring[ring.length - 1] ?? [0, 0];
        writeInteriors(
          interiors.map((r, hj) =>
            hj === h ? [...r, [last[0] + 10, last[1] + 10] as [number, number]] : r
          )
        );
      };

      const removeHole = (h: number) => {
        writeInteriors(interiors.filter((_, hj) => hj !== h));
      };

      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {t('annotate.properties.points')}
            </span>
            <div className="flex items-center gap-1">
              <span className="font-mono text-xs">{points.length}</span>
              {!selected.isLocked && (
                <Hint label={t('annotate.properties.addPoint')}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={addPoint}
                    aria-label={t('annotate.properties.addPoint')}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </Hint>
              )}
            </div>
          </div>
          <PointRows
            points={points}
            minCount={minCount}
            locked={selected.isLocked}
            xLabel={t('annotate.properties.x')}
            yLabel={t('annotate.properties.y')}
            removeLabel={t('annotate.properties.removePoint')}
            onSetCoord={setCoord}
            onRemovePoint={removePoint}
          />
          {isPolygon &&
            interiors.map((ring, h) => (
              <div
                key={h}
                className="flex flex-col gap-1.5 border-t border-border/60 pt-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {t('annotate.properties.hole', {index: h + 1})}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-xs">{ring.length}</span>
                    {!selected.isLocked && (
                      <>
                        <Hint label={t('annotate.properties.addPoint')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => addHolePoint(h)}
                            aria-label={t('annotate.properties.addPoint')}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </Hint>
                        <Hint label={t('annotate.properties.removeHole')}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive"
                            onClick={() => removeHole(h)}
                            aria-label={t('annotate.properties.removeHole')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </Hint>
                      </>
                    )}
                  </div>
                </div>
                <PointRows
                  points={ring}
                  minCount={3}
                  locked={selected.isLocked}
                  xLabel={t('annotate.properties.x')}
                  yLabel={t('annotate.properties.y')}
                  removeLabel={t('annotate.properties.removePoint')}
                  onSetCoord={(i, axis, value) => setHoleCoord(h, i, axis, value)}
                  onRemovePoint={i => removeHolePoint(h, i)}
                />
              </div>
            ))}
        </div>
      );
    }

    if (selected.geometryType === 'keypoints') {
      const g = selected.geometry as KeypointsGeometry;
      const setNodeCoord = (i: number, axis: 'x' | 'y', value: number) => {
        onUpdateKeypoints?.(selected.id, {
          ...g,
          nodes: g.nodes.map((n, j) => (j === i ? {...n, [axis]: value} : n)),
        });
      };
      const setNodeVisibility = (i: number, visibility: KeypointVisibility) =>
        onUpdateKeypoints?.(selected.id, {
          ...g,
          nodes: g.nodes.map((n, j) => (j === i ? {...n, visibility} : n)),
        });
      const setStyle = (patch: Partial<KeypointsGeometry>) =>
        onUpdateKeypoints?.(selected.id, {...g, ...patch});
      return (
        <div className="flex flex-col gap-1.5">
          {/* Point diameter and bone stroke width, both in image px. */}
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label={t('annotate.properties.pointSize')}
              value={round(g.pointSize ?? 8)}
              min={1}
              onChange={v => setStyle({pointSize: v})}
              disabled={selected.isLocked}
            />
            <NumberField
              label={t('annotate.properties.lineWidth')}
              value={round(g.lineWidth ?? 2)}
              min={1}
              onChange={v => setStyle({lineWidth: v})}
              disabled={selected.isLocked}
            />
          </div>
          <div className="flex items-center justify-between border-t pt-1.5">
            <span className="text-xs text-muted-foreground">
              {t('annotate.properties.nodes')}
            </span>
            <span className="font-mono text-xs">{g.nodes.length}</span>
          </div>
          <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto" role="list">
            {g.nodes.map((node, i) => (
              <li key={i} className="flex items-center gap-1">
                <span
                  className="w-14 shrink-0 truncate text-[10px] text-muted-foreground"
                  title={node.name ?? `${i + 1}`}
                >
                  {node.name ?? i + 1}
                </span>
                <NumberInput
                  spinnerSize="sm"
                  wrapperClassName="min-w-0 flex-1"
                  value={round(node.x)}
                  step={1}
                  disabled={selected.isLocked}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) setNodeCoord(i, 'x', v);
                  }}
                  className="h-7 text-xs"
                  aria-label={`${node.name ?? i + 1} ${t('annotate.properties.x')}`}
                />
                <NumberInput
                  spinnerSize="sm"
                  wrapperClassName="min-w-0 flex-1"
                  value={round(node.y)}
                  step={1}
                  disabled={selected.isLocked}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) setNodeCoord(i, 'y', v);
                  }}
                  className="h-7 text-xs"
                  aria-label={`${node.name ?? i + 1} ${t('annotate.properties.y')}`}
                />
                <VisibilityCycleButton
                  visibility={nodeVisibility(node)}
                  disabled={selected.isLocked}
                  title={t('annotate.help.cycleJoint')}
                  stateLabel={t(VIS_STATE_KEYS[nodeVisibility(node)])}
                  onCycle={next => setNodeVisibility(i, next)}
                />
              </li>
            ))}
          </ul>
        </div>
      );
    }

    return null;
  };

  // Keyframe controls — available for every geometry type in video mode. The
  // object is editable on the frames where it has a keyframe; "Add keyframe"
  // clones its current geometry onto the playhead frame so it can then diverge.
  const onKeyframe = selected.frameIndex === currentFrame;
  // Track exposure (video): how many keyframes the selected object's track has,
  // plus the compatible tracks it could be appended to (same geometry, not its
  // own, no frame collision on the selected object's frame).
  const selectedTrackId = selected.trackId ?? null;
  const trackKeyframeCount = selectedTrackId
    ? annotations.filter(a => a.trackId === selectedTrackId).length
    : 0;
  const assignableTracks = (() => {
    if (!onAssignTrack || selectedTrackId) return [];
    const byTrack = new Map<string, EditorAnnotation[]>();
    for (const a of annotations) {
      if (!a.trackId || a.geometryType !== selected.geometryType) continue;
      const list = byTrack.get(a.trackId) ?? [];
      list.push(a);
      byTrack.set(a.trackId, list);
    }
    const result: Array<{trackId: string; label: string}> = [];
    for (const [trackId, members] of byTrack) {
      // Skip a track that already has a keyframe on the selected object's frame.
      if (
        selected.frameIndex !== null &&
        selected.frameIndex !== undefined &&
        members.some(m => m.frameIndex === selected.frameIndex)
      ) {
        continue;
      }
      const clsName = classes.find(c => c.id === members[0].classId)?.name ?? '';
      result.push({
        trackId,
        label: t('annotate.track.optionLabel', {
          name: clsName || t('annotate.track.untitled'),
          count: members.length,
        }),
      });
    }
    return result;
  })();
  const videoControls =
    isVideo && (onAddKeyframe || onRemoveKeyframe) ? (
      <div className="flex flex-col gap-1.5 border-t pt-2">
        {selected.frameIndex !== null && selected.frameIndex !== undefined && (
          <p className="text-[10px] text-muted-foreground">
            {t('annotate.timeline.frameLabel')} {selected.frameIndex}
          </p>
        )}
        <div className="flex gap-1.5">
          {onAddKeyframe && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 flex-1 text-xs"
              onClick={() => onAddKeyframe(selected.id)}
              disabled={selected.isLocked || onKeyframe}
            >
              <Diamond className="mr-1 h-3 w-3" />
              {t('annotate.addKeyframe', {frame: currentFrame})}
            </Button>
          )}
          {onRemoveKeyframe && onKeyframe && (
            <Hint label={t('annotate.timeline.removeKeyframe')}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive"
                aria-label={t('annotate.timeline.removeKeyframe')}
                onClick={() => onRemoveKeyframe(selected.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </Hint>
          )}
        </div>
        {/* Track exposure: identify the object's track and detach it, or append
            a track-less object to a compatible existing track. */}
        {selectedTrackId ? (
          <div className="flex items-center gap-1.5">
            <span className="flex-1 truncate font-mono text-[10px] text-muted-foreground">
              {t('annotate.track.label')} {selectedTrackId.slice(0, 8)} ·{' '}
              {t('annotate.track.keyframes', {count: trackKeyframeCount})}
            </span>
            {onDetachTrack && (
              <Hint label={t('annotate.track.detach')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label={t('annotate.track.detach')}
                  onClick={() => onDetachTrack([selected.id])}
                >
                  <Split className="h-3.5 w-3.5" />
                </Button>
              </Hint>
            )}
          </div>
        ) : assignableTracks.length > 0 ? (
          <label className="flex flex-col gap-1 text-[10px] text-muted-foreground">
            {t('annotate.track.assignLabel')}
            <Select
              value=""
              onValueChange={value => onAssignTrack?.(selected.id, value)}
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue placeholder={t('annotate.track.assignPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {assignableTracks.map(tr => (
                  <SelectItem key={tr.trackId} value={tr.trackId} className="text-xs">
                    {tr.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : null}
      </div>
    ) : null;

  // Class picker: reassigning must stay within the object's geometry, so only
  // classes of the same geometry (or the 'any' wildcard) are offered — the same
  // rule used when drawing and in the right-click menu. Keypoints are pinned to
  // their skeleton preset's class, so their picker is shown read-only.
  const isKeypoints = selected.geometryType === 'keypoints';
  const classOptions = classes.filter(
    c => c.geometry_type === selected.geometryType || c.geometry_type === 'any'
  );
  const classSelect = onChangeClass && classOptions.length > 0 && (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{t('annotate.properties.class')}</span>
      <Select
        value={selected.classId ?? undefined}
        onValueChange={v => onChangeClass(selected.id, v)}
        disabled={selected.isLocked || isKeypoints}
      >
        <SelectTrigger
          className="h-8 text-xs"
          aria-label={t('annotate.properties.class')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {classOptions.map(cls => (
            <SelectItem key={cls.id} value={cls.id} className="text-xs">
              <span className="flex items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded"
                  style={{backgroundColor: cls.color}}
                />
                <span className="truncate">{cls.name}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );

  // A classification label has no geometry to edit and is scoped to the whole
  // sample, so neither the geometry editor nor the keyframe/track controls
  // apply. Its class is shown read-only: re-pointing it at another class is
  // what toggling the two labels in the Classes panel already does, and doing
  // it here could silently duplicate a label the sample already carries.
  // Object tags are dropped for the same reason: the label describes the whole
  // sample, so anything worth tagging belongs on the sample tags instead.
  if (selected.geometryType === 'classification') {
    const cls = classes.find(c => c.id === selected.classId);
    return (
      <div className="flex flex-col">
        <div className="flex flex-col gap-2 p-2">
          <div className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">
              {t('annotate.properties.class')}
            </span>
            <span className="flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded"
                style={{backgroundColor: cls?.color ?? '#888'}}
                role="presentation"
              />
              <span className="truncate">
                {cls?.name ?? t('annotate.properties.unknownClass')}
              </span>
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {t('annotate.properties.sampleLabelHint')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 p-2">
        {classSelect}
        {renderGeometry()}
        {videoControls}
      </div>
      {tagsSection && <div className="border-t">{tagsSection}</div>}
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
  disabled?: boolean;
}

function NumberField({
  label,
  value,
  onChange,
  min,
  step = 1,
  disabled,
}: NumberFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <NumberInput
        spinnerSize="sm"
        value={value}
        min={min}
        step={step}
        disabled={disabled}
        onChange={e => {
          const next = parseFloat(e.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
        className="h-7 text-xs"
      />
    </label>
  );
}

export default memo(ObjectProperties);
