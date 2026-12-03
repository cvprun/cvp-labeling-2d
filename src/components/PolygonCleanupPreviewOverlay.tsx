import type {PolygonGeometry} from '@/types/dataset';

export interface PolygonCleanupPreview {
  id: string;
  /** The cleaned-up shape, in image coordinates. */
  geometry: PolygonGeometry;
  /** The owning class's colour, so a preview reads as that object. */
  color: string;
}

interface PolygonCleanupPreviewOverlayProps {
  previews: PolygonCleanupPreview[];
  /** Konva stage transform — image→screen is `coord * scale + position`. */
  scale: number;
  position: {x: number; y: number};
}

/**
 * Preview of what a vertex cleanup would leave behind.
 *
 * An SVG layered over the canvas rather than a Konva layer, for the same reason
 * `AutoLabelPreviewOverlay` is: nothing here is an annotation yet, so it must
 * stay out of the editor's hit-testing and selection. The points are already in
 * image space, so the canvas' own `coord * scale + position` is the whole
 * transform and the preview follows pan and zoom for free.
 */
export default function PolygonCleanupPreviewOverlay({
  previews,
  scale,
  position,
}: PolygonCleanupPreviewOverlayProps) {
  const toScreenX = (x: number) => x * scale + position.x;
  const toScreenY = (y: number) => y * scale + position.y;

  const ringPoints = (ring: Array<[number, number]>) =>
    ring.map(([x, y]) => `${toScreenX(x)},${toScreenY(y)}`).join(' ');

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      data-testid="polygon-cleanup-preview"
    >
      {previews.map(preview => {
        const rings = [
          preview.geometry.exterior,
          ...(preview.geometry.interiors ?? []),
        ];
        return (
          <g key={preview.id} data-testid={`polygon-cleanup-preview-${preview.id}`}>
            {rings.map((ring, ringIndex) => (
              <polygon
                key={ringIndex}
                points={ringPoints(ring)}
                fill={ringIndex === 0 ? preview.color : 'none'}
                fillOpacity={ringIndex === 0 ? 0.2 : 0}
                stroke={preview.color}
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            ))}
            {/* The anchors are the point of the whole exercise, so show exactly
                how many would be left. */}
            {rings.flatMap((ring, ringIndex) =>
              ring.map(([x, y], i) => (
                <circle
                  key={`${ringIndex}-${i}`}
                  cx={toScreenX(x)}
                  cy={toScreenY(y)}
                  r={3.5}
                  fill={preview.color}
                  stroke="#ffffff"
                  strokeWidth={1}
                />
              ))
            )}
          </g>
        );
      })}
    </svg>
  );
}
