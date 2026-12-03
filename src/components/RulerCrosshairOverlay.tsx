import {memo, useMemo} from 'react';

interface RulerCrosshairOverlayProps {
  /** Konva stage transform — image→screen is `coord * scale + position`. */
  scale: number;
  position: {x: number; y: number};
  /** Canvas viewport size in screen pixels. */
  stageSize: {width: number; height: number};
  /** Natural image size in pixels; ticks are clamped to this range. */
  imageSize: {width: number; height: number};
  /** Cursor position in image space (from CanvasViewport), or null when off-canvas. */
  cursor: {x: number; y: number} | null;
  showRuler: boolean;
  showCrosshair: boolean;
}

/** Thickness (px) of the ruler strips along the top and left edges. */
const RULER_SIZE = 20;
/** Target on-screen spacing between major ticks; the image-space step is
 *  snapped to the nearest "nice" number that keeps ticks near this density. */
const TARGET_TICK_PX = 80;

/** Snap a raw pixel step to a 1/2/5·10ⁿ "nice" number for readable labels. */
function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / pow;
  const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return mult * pow;
}

interface Tick {
  /** Image-space coordinate. */
  value: number;
  /** Screen-space coordinate along the ruler. */
  pos: number;
}

/** Build the major ticks visible within [0, extent] along one axis. */
function buildTicks(
  scale: number,
  offset: number,
  viewport: number,
  extent: number
): {ticks: Tick[]; step: number} {
  const step = niceStep(TARGET_TICK_PX / scale);
  const minImg = Math.max(0, Math.floor((0 - offset) / scale));
  const maxImg = Math.min(extent, Math.ceil((viewport - offset) / scale));
  const ticks: Tick[] = [];
  if (maxImg >= minImg && step > 0) {
    const first = Math.ceil(minImg / step) * step;
    for (let v = first; v <= maxImg; v += step) {
      ticks.push({value: v, pos: v * scale + offset});
    }
  }
  return {ticks, step};
}

/**
 * HTML/SVG overlay that draws pixel rulers along the canvas edges and a dashed
 * crosshair that follows the cursor. Kept out of CanvasViewport (like
 * IssueMarkersOverlay) so the Konva canvas stays untouched; every tick
 * and line uses the same `coord * scale + position` transform as the stage, so
 * they track pan/zoom exactly.
 */
function RulerCrosshairOverlay({
  scale,
  position,
  stageSize,
  imageSize,
  cursor,
  showRuler,
  showCrosshair,
}: RulerCrosshairOverlayProps) {
  const xTicks = useMemo(
    () =>
      showRuler
        ? buildTicks(scale, position.x, stageSize.width, imageSize.width)
        : {ticks: [], step: 0},
    [showRuler, scale, position.x, stageSize.width, imageSize.width]
  );
  const yTicks = useMemo(
    () =>
      showRuler
        ? buildTicks(scale, position.y, stageSize.height, imageSize.height)
        : {ticks: [], step: 0},
    [showRuler, scale, position.y, stageSize.height, imageSize.height]
  );

  if (!showRuler && !showCrosshair) return null;
  if (imageSize.width <= 0 || imageSize.height <= 0) return null;

  // Cursor position in screen space, only when it lies within the image.
  const cursorScreen =
    cursor &&
    cursor.x >= 0 &&
    cursor.y >= 0 &&
    cursor.x <= imageSize.width &&
    cursor.y <= imageSize.height
      ? {x: cursor.x * scale + position.x, y: cursor.y * scale + position.y}
      : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {showCrosshair && cursorScreen && (
        <svg
          className="absolute inset-0 text-sky-400"
          width={stageSize.width}
          height={stageSize.height}
        >
          <line
            x1={cursorScreen.x}
            y1={0}
            x2={cursorScreen.x}
            y2={stageSize.height}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.85}
          />
          <line
            x1={0}
            y1={cursorScreen.y}
            x2={stageSize.width}
            y2={cursorScreen.y}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.85}
          />
        </svg>
      )}

      {showRuler && (
        <>
          {/* Top ruler (X axis) */}
          <div
            className="absolute left-0 top-0 border-b border-border bg-background/85 text-muted-foreground"
            style={{width: stageSize.width, height: RULER_SIZE}}
          >
            <svg width={stageSize.width} height={RULER_SIZE}>
              {xTicks.ticks.map(({value, pos}) => (
                <g key={value}>
                  <line
                    x1={pos}
                    y1={RULER_SIZE - 6}
                    x2={pos}
                    y2={RULER_SIZE}
                    stroke="currentColor"
                    strokeWidth={1}
                    opacity={0.6}
                  />
                  <text
                    x={pos + 2}
                    y={9}
                    fontSize={9}
                    fill="currentColor"
                    dominantBaseline="middle"
                  >
                    {value}
                  </text>
                </g>
              ))}
              {cursorScreen && (
                <line
                  x1={cursorScreen.x}
                  y1={0}
                  x2={cursorScreen.x}
                  y2={RULER_SIZE}
                  stroke="#38bdf8"
                  strokeWidth={1}
                />
              )}
            </svg>
          </div>

          {/* Left ruler (Y axis) */}
          <div
            className="absolute left-0 top-0 border-r border-border bg-background/85 text-muted-foreground"
            style={{width: RULER_SIZE, height: stageSize.height}}
          >
            <svg width={RULER_SIZE} height={stageSize.height}>
              {yTicks.ticks.map(({value, pos}) => (
                <g key={value}>
                  <line
                    x1={RULER_SIZE - 6}
                    y1={pos}
                    x2={RULER_SIZE}
                    y2={pos}
                    stroke="currentColor"
                    strokeWidth={1}
                    opacity={0.6}
                  />
                  <text
                    x={9}
                    y={pos + 2}
                    fontSize={9}
                    fill="currentColor"
                    textAnchor="middle"
                    transform={`rotate(-90 9 ${pos + 2})`}
                  >
                    {value}
                  </text>
                </g>
              ))}
              {cursorScreen && (
                <line
                  x1={0}
                  y1={cursorScreen.y}
                  x2={RULER_SIZE}
                  y2={cursorScreen.y}
                  stroke="#38bdf8"
                  strokeWidth={1}
                />
              )}
            </svg>
          </div>

          {/* Corner box hides the overlap of the two ruler strips. */}
          <div
            className="absolute left-0 top-0 border-b border-r border-border bg-background"
            style={{width: RULER_SIZE, height: RULER_SIZE}}
          />
        </>
      )}
    </div>
  );
}

export default memo(RulerCrosshairOverlay);
