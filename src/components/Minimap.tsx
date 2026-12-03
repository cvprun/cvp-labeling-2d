import {memo, useRef, useState} from 'react';

interface MinimapProps {
  imageUrl?: string;
  imageSize: {width: number; height: number};
  stageSize: {width: number; height: number};
  scale: number;
  position: {x: number; y: number};
  onNavigate?: (position: {x: number; y: number}) => void;
  size?: number;
}

function Minimap({
  imageUrl,
  imageSize,
  stageSize,
  scale,
  position,
  onNavigate,
  size = 180,
}: MinimapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  if (!imageUrl || imageSize.width === 0 || imageSize.height === 0) {
    return null;
  }

  const aspect = imageSize.width / imageSize.height;
  const mapWidth = aspect >= 1 ? size : size * aspect;
  const mapHeight = aspect >= 1 ? size / aspect : size;
  const mapScale = mapWidth / imageSize.width;

  // Viewport rectangle in minimap coordinates. Stage shows [-position.x,
  // -position.x + stageSize.width] horizontally in image-space / scale.
  const viewX = (-position.x / scale) * mapScale;
  const viewY = (-position.y / scale) * mapScale;
  const viewW = (stageSize.width / scale) * mapScale;
  const viewH = (stageSize.height / scale) * mapScale;

  const navigateTo = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    // Map pointer to image-space, then compute stagePosition so the pointed
    // location lands at the center of the viewport.
    const imageX = localX / mapScale;
    const imageY = localY / mapScale;
    onNavigate?.({
      x: stageSize.width / 2 - imageX * scale,
      y: stageSize.height / 2 - imageY * scale,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Keep the gesture inside the minimap: no native image drag/selection,
    // and no click-through to the canvas underneath.
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    navigateTo(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
    navigateTo(e.clientX, e.clientY);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={e => e.stopPropagation()}
      className={`pointer-events-auto absolute bottom-2 right-2 touch-none select-none overflow-hidden rounded border border-border/50 bg-slate-900/80 shadow ${
        dragging ? 'cursor-grabbing' : 'cursor-pointer'
      }`}
      style={{width: mapWidth, height: mapHeight}}
      data-testid="minimap"
    >
      <img
        src={imageUrl}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover opacity-70"
      />
      {/* Unclamped on purpose: when the stage pans past the image edges the
          rect follows into negative space and overflow-hidden clips it. */}
      <div
        className="absolute border-2 border-primary bg-primary/10"
        style={{left: viewX, top: viewY, width: viewW, height: viewH}}
        data-testid="minimap-viewport"
      />
    </div>
  );
}

export default memo(Minimap);
