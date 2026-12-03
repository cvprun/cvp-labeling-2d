import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ChevronFirst,
  ChevronLast,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {EditorAnnotation} from '@/store/annotation-editor';
import type {ClassDef, SampleTag, TagMeta} from '@/types/dataset';

interface TimelinePanelProps {
  annotations: EditorAnnotation[];
  classes: ClassDef[];
  totalFrames: number;
  currentFrame: number;
  fps: number;
  isPlaying: boolean;
  selectedIds?: string[];
  onSeek: (frame: number) => void;
  onTogglePlay: () => void;
  onSelectObject?: (id: string) => void;
  sampleTags?: SampleTag[];
  tagMetas?: TagMeta[];
}

/** One drawn object across the video — its keyframes keyed by frame index. */
interface TrackRow {
  /** Stable key for the row (trackId, or the lone annotation's id). */
  key: string;
  label: string;
  color: string;
  /** frame → annotation id, the editable keyframe sitting on that frame. */
  keyframes: Map<number, string>;
  /** All annotation ids belonging to this track (for selection highlight). */
  ids: Set<string>;
  minFrame: number;
  maxFrame: number;
}

const LABEL_COL = 'w-28';
const ROW_H = 'h-6';

const HEIGHT_STORAGE_KEY = 'cvp.annotate.timelineHeight';
const HEIGHT_MIN = 112;
const HEIGHT_MAX = 360;
const HEIGHT_DEFAULT = 184;

function loadHeight(): number {
  if (typeof localStorage === 'undefined') return HEIGHT_DEFAULT;
  const raw = Number(localStorage.getItem(HEIGHT_STORAGE_KEY));
  if (Number.isFinite(raw) && raw >= HEIGHT_MIN && raw <= HEIGHT_MAX) return raw;
  return HEIGHT_DEFAULT;
}

const ZOOM_MIN = 1;
const ZOOM_MAX = 40;
/** Wheel sensitivity — ~100px of deltaY multiplies the zoom by ~e^0.18 ≈ 1.2. */
const ZOOM_WHEEL_FACTOR = 0.0018;

/** Evenly spaced ruler ticks (frame numbers) that stay readable at any width. */
function rulerTicks(maxFrame: number, zoom: number): number[] {
  if (maxFrame <= 0) return [0];
  const segments = Math.min(Math.round(10 * zoom), maxFrame);
  const out: number[] = [];
  for (let i = 0; i <= segments; i++) {
    out.push(Math.round((i / segments) * maxFrame));
  }
  return Array.from(new Set(out));
}

function TimelinePanel({
  annotations,
  classes,
  totalFrames,
  currentFrame,
  fps,
  isPlaying,
  selectedIds = [],
  onSeek,
  onTogglePlay,
  onSelectObject,
  sampleTags = [],
  tagMetas = [],
}: TimelinePanelProps) {
  const {t} = useEditorI18n();
  const laneRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(loadHeight);
  // Kept in sync via the effect below so the resize handler can read the live
  // height without re-subscribing; never written during render.
  const heightRef = useRef(height);
  // Horizontal zoom of the lane area (1 = whole video fits the panel width).
  const [zoom, setZoom] = useState(ZOOM_MIN);
  // Mirror for the native wheel listener, which subscribes once on mount.
  const zoomRef = useRef(zoom);
  // Cursor anchor captured on wheel, consumed after the zoomed re-render so the
  // frame under the pointer stays put.
  const zoomAnchorRef = useRef<{ratio: number; cursorX: number} | null>(null);

  const maxFrame = Math.max(0, totalFrames - 1);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const tracks = useMemo<TrackRow[]>(() => {
    const classById = new Map(classes.map(c => [c.id, c]));
    const byTrack = new Map<string, TrackRow>();
    annotations.forEach((a, idx) => {
      if (a.frameIndex === null || a.frameIndex === undefined) return;
      const cls = classById.get(a.classId);
      const key = a.trackId ?? a.id;
      let row = byTrack.get(key);
      if (!row) {
        row = {
          key,
          label: cls?.name ?? `#${idx + 1}`,
          color: cls?.color ?? '#888888',
          keyframes: new Map(),
          ids: new Set(),
          minFrame: a.frameIndex,
          maxFrame: a.frameIndex,
        };
        byTrack.set(key, row);
      }
      row.keyframes.set(a.frameIndex, a.id);
      row.ids.add(a.id);
      row.minFrame = Math.min(row.minFrame, a.frameIndex);
      row.maxFrame = Math.max(row.maxFrame, a.frameIndex);
    });
    return Array.from(byTrack.values());
  }, [annotations, classes]);

  const tagRanges = useMemo(
    () =>
      sampleTags
        .filter(tg => tg.frame_index !== null || tg.frame_end !== null)
        .map(tg => {
          const meta = tagMetas.find(m => m.id === tg.tag_meta_id);
          return meta ? {tg, meta} : null;
        })
        .filter((v): v is {tg: SampleTag; meta: TagMeta} => v !== null),
    [sampleTags, tagMetas]
  );

  const ticks = useMemo(() => rulerTicks(maxFrame, zoom), [maxFrame, zoom]);

  const frameFromClientX = useCallback(
    (clientX: number) => {
      const el = contentRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return Math.round(ratio * maxFrame);
    },
    [maxFrame]
  );

  const handleScrub = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Ignore clicks that originate on a keyframe marker or tag chip — those
      // have their own handlers and call stopPropagation.
      e.currentTarget.setPointerCapture(e.pointerId);
      onSeek(frameFromClientX(e.clientX));
    },
    [frameFromClientX, onSeek]
  );

  const handleScrubMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.buttons !== 1) return;
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      onSeek(frameFromClientX(e.clientX));
    },
    [frameFromClientX, onSeek]
  );

  // Drag the top border to resize the panel height (persisted to localStorage).
  const handleResizeStart = useCallback((clientY: number) => {
    const startY = clientY;
    const startHeight = heightRef.current;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    const onMove = (ev: PointerEvent) => {
      const next = Math.min(
        HEIGHT_MAX,
        Math.max(HEIGHT_MIN, startHeight + (startY - ev.clientY))
      );
      heightRef.current = next;
      setHeight(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try {
        localStorage.setItem(HEIGHT_STORAGE_KEY, String(heightRef.current));
      } catch {
        // ignore private-mode / quota write errors
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const pct = (frame: number) => (maxFrame > 0 ? (frame / maxFrame) * 100 : 0);
  const playheadPct = Math.min(100, Math.max(0, pct(currentFrame)));

  const currentSeconds = (currentFrame / Math.max(1, fps)).toFixed(2);
  const totalSeconds = (maxFrame / Math.max(1, fps)).toFixed(2);

  const step = (delta: number) =>
    onSeek(Math.min(maxFrame, Math.max(0, currentFrame + delta)));

  // Keep the height in sync if another tab changed it (cheap, mount-only init is
  // enough; this effect just guards against a stale closure on remount).
  useEffect(() => {
    heightRef.current = height;
  }, [height]);

  // Wheel over the lane area zooms around the cursor. Native listener because
  // React registers `onWheel` passively, which forbids preventDefault.
  useEffect(() => {
    const el = laneRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Sideways wheel / shift+wheel pans instead of zooming.
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        el.scrollLeft += e.deltaX;
        return;
      }
      if (e.shiftKey) {
        el.scrollLeft += e.deltaY;
        return;
      }
      const prev = zoomRef.current;
      const next = Math.min(
        ZOOM_MAX,
        Math.max(ZOOM_MIN, prev * Math.exp(-e.deltaY * ZOOM_WHEEL_FACTOR))
      );
      if (next === prev) return;
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const contentWidth = el.clientWidth * prev;
      zoomAnchorRef.current = {
        ratio: contentWidth > 0 ? (el.scrollLeft + cursorX) / contentWidth : 0,
        cursorX,
      };
      zoomRef.current = next;
      setZoom(next);
    };
    el.addEventListener('wheel', onWheel, {passive: false});
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // After the zoomed content re-renders, restore the frame under the cursor.
  useLayoutEffect(() => {
    const el = laneRef.current;
    const anchor = zoomAnchorRef.current;
    if (!el || !anchor) return;
    zoomAnchorRef.current = null;
    el.scrollLeft = anchor.ratio * el.clientWidth * zoom - anchor.cursorX;
  }, [zoom]);

  const resetZoom = useCallback(() => {
    zoomRef.current = ZOOM_MIN;
    setZoom(ZOOM_MIN);
  }, []);

  return (
    <div className="flex shrink-0 flex-col border-t bg-card" style={{height}}>
      {/* Resize handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={t('annotate.timeline.resize')}
        className="h-1 shrink-0 cursor-row-resize bg-border transition-colors hover:bg-primary/40"
        onPointerDown={e => {
          e.preventDefault();
          handleResizeStart(e.clientY);
        }}
      />

      {/* Playback controls */}
      <div className="flex items-center gap-1 border-b px-2 py-1 text-xs text-muted-foreground">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t('annotate.frameFirst')}
          onClick={() => onSeek(0)}
        >
          <ChevronFirst className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t('annotate.framePrev')}
          onClick={() => step(-1)}
        >
          <SkipBack className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant={isPlaying ? 'default' : 'ghost'}
          size="icon"
          className="h-7 w-7"
          aria-label={isPlaying ? t('annotate.framePause') : t('annotate.framePlay')}
          onClick={onTogglePlay}
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t('annotate.frameNext')}
          onClick={() => step(1)}
        >
          <SkipForward className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t('annotate.frameLast')}
          onClick={() => onSeek(maxFrame)}
        >
          <ChevronLast className="h-3.5 w-3.5" />
        </Button>
        <span className="ml-2 font-mono tabular-nums text-foreground">
          {currentFrame} / {maxFrame}
        </span>
        <span className="text-muted-foreground/60">·</span>
        <span className="font-mono tabular-nums">
          {currentSeconds}s / {totalSeconds}s
        </span>
        <span className="ml-auto flex items-center gap-1">
          {zoom > ZOOM_MIN && (
            <Hint label={t('annotate.timeline.zoomReset')}>
              <button
                type="button"
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] hover:bg-accent"
                onClick={resetZoom}
              >
                {zoom.toFixed(1)}×
              </button>
            </Hint>
          )}
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
            {t('annotate.timeline.fps', {fps})}
          </span>
        </span>
      </div>

      {/* Ruler + lanes */}
      <div className="flex min-h-0 flex-1">
        {/* Left label column — stays aligned with the lanes row-for-row. */}
        <div className={cn('shrink-0 border-r bg-muted/20', LABEL_COL)}>
          <div
            className={cn(
              'border-b px-2 text-[10px] leading-6 text-muted-foreground',
              ROW_H
            )}
          >
            {t('annotate.timeline.frameLabel')}
          </div>
          <div className="overflow-hidden">
            {tracks.map(track => {
              const isSel = Array.from(track.ids).some(id => selectedSet.has(id));
              const firstId =
                track.keyframes.get(track.minFrame) ?? Array.from(track.ids)[0];
              return (
                <Hint key={track.key} label={t('annotate.timeline.seekToObject')}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-1.5 px-2 text-left text-[11px] hover:bg-accent/50',
                      ROW_H,
                      isSel && 'bg-accent'
                    )}
                    onClick={() => {
                      onSelectObject?.(firstId);
                      onSeek(track.minFrame);
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{backgroundColor: track.color}}
                    />
                    <span className="truncate">{track.label}</span>
                  </button>
                </Hint>
              );
            })}
            {tagRanges.map(({tg, meta}) => (
              <div
                key={`tag-${tg.id}`}
                className={cn(
                  'flex items-center gap-1.5 px-2 text-[11px] text-muted-foreground',
                  ROW_H
                )}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{backgroundColor: meta.color}}
                />
                <span className="truncate">{meta.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Lane column — scrubbable, wheel-zoomable, with the playhead overlay. */}
        <div
          ref={laneRef}
          data-testid="timeline-lane"
          className="relative min-w-0 flex-1 cursor-pointer select-none overflow-auto"
          onPointerDown={handleScrub}
          onPointerMove={handleScrubMove}
        >
          <div
            ref={contentRef}
            data-testid="timeline-lane-content"
            className="relative min-h-full"
            style={{width: `${zoom * 100}%`}}
          >
            {/* Ruler */}
            <div className={cn('sticky top-0 z-10 border-b bg-card', ROW_H)}>
              {ticks.map(frame => (
                <div
                  key={frame}
                  className="absolute top-0 flex h-full flex-col items-center"
                  style={{
                    left: `${pct(frame)}%`,
                    transform: 'translateX(-50%)',
                  }}
                >
                  <span className="px-1 font-mono text-[9px] leading-6 text-muted-foreground">
                    {frame}
                  </span>
                </div>
              ))}
              {ticks.map(frame => (
                <span
                  key={`tick-${frame}`}
                  className="absolute bottom-0 h-1.5 w-px bg-border"
                  style={{left: `${pct(frame)}%`}}
                />
              ))}
            </div>

            {tracks.length === 0 && tagRanges.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted-foreground">
                {t('annotate.timeline.noObjects')}
              </p>
            ) : (
              <>
                {/* Object tracks */}
                {tracks.map(track => {
                  const isSel = Array.from(track.ids).some(id => selectedSet.has(id));
                  return (
                    <div key={track.key} className={cn('relative', ROW_H)}>
                      {/* Span from first to last keyframe */}
                      {track.maxFrame > track.minFrame && (
                        <span
                          className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full"
                          style={{
                            left: `${pct(track.minFrame)}%`,
                            width: `${pct(track.maxFrame) - pct(track.minFrame)}%`,
                            backgroundColor: track.color,
                            opacity: isSel ? 0.9 : 0.45,
                          }}
                        />
                      )}
                      {Array.from(track.keyframes.entries()).map(([frame, id]) => (
                        <button
                          key={frame}
                          type="button"
                          aria-label={`${track.label} · ${frame}`}
                          className={cn(
                            'absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border transition-transform hover:scale-125',
                            selectedSet.has(id)
                              ? 'border-primary ring-1 ring-primary'
                              : 'border-background'
                          )}
                          style={{
                            left: `${pct(frame)}%`,
                            backgroundColor: track.color,
                          }}
                          onPointerDown={e => e.stopPropagation()}
                          onClick={e => {
                            e.stopPropagation();
                            onSelectObject?.(id);
                            onSeek(frame);
                          }}
                        />
                      ))}
                    </div>
                  );
                })}

                {/* Tag ranges */}
                {tagRanges.map(({tg, meta}) => {
                  const start = tg.frame_index ?? 0;
                  const end = tg.frame_end ?? maxFrame;
                  return (
                    <div key={`tagrow-${tg.id}`} className={cn('relative', ROW_H)}>
                      <span
                        className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded"
                        style={{
                          left: `${pct(start)}%`,
                          width: `${Math.max(0.5, pct(end) - pct(start))}%`,
                          backgroundColor: meta.color,
                          opacity: 0.7,
                        }}
                      />
                    </div>
                  );
                })}
              </>
            )}

            {/* Playhead — spans the full scroll content height. */}
            <div
              className="pointer-events-none absolute top-0 z-20 w-px bg-primary"
              style={{left: `${playheadPct}%`, height: '100%'}}
            >
              <span className="absolute -left-[3px] top-0 h-1.5 w-1.5 rounded-full bg-primary" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(TimelinePanel);
