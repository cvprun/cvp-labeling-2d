import {memo, useState} from 'react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {Popover, PopoverContent, PopoverTrigger} from '@/ui/popover';
import {useEditorI18n} from '@/i18n/useEditorI18n';

/** Zoom levels offered by the picker (%); ones outside the bounds are dropped. */
const ZOOM_PRESETS = [10, 25, 50, 75, 100, 150, 200, 400, 800];

interface EditorFooterProps {
  /**
   * Pointer position in image pixels. `null` holds the readout's slot while the
   * pointer sits off-canvas; omit it and the slot goes away entirely.
   */
  cursor?: {x: number; y: number} | null;
  imageSize?: {width: number; height: number};
  annotationCount?: number;
  /** Zoom as a multiplier: 1 = 100% (the stage scale). */
  scale?: number;
  /** Zoom picker bounds, as the same multiplier. */
  minScale?: number;
  maxScale?: number;
  /** Jump to an exact zoom. Without it the readout stays a plain label. */
  onScaleChange?: (scale: number) => void;
  /** Re-frame the view; offered inside the zoom picker when given. */
  onFitToScreen?: () => void;
  sampleStatus?: string;
}

function EditorFooter({
  cursor,
  imageSize,
  annotationCount = 0,
  scale = 1,
  minScale = 0.1,
  maxScale = 10,
  onScaleChange,
  onFitToScreen,
  sampleStatus,
}: EditorFooterProps) {
  const {t} = useEditorI18n();
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomDraft, setZoomDraft] = useState('');

  const pct = Math.round(scale * 100);
  const minPct = Math.round(minScale * 100);
  const maxPct = Math.round(maxScale * 100);
  const presets = ZOOM_PRESETS.filter(p => p >= minPct && p <= maxPct);

  // Seed the draft from the live zoom every time the picker opens, so typing
  // always starts from what the viewport actually shows.
  const handleZoomOpenChange = (open: boolean) => {
    if (open) {
      setZoomDraft(String(pct));
    }
    setZoomOpen(open);
  };

  const applyZoom = (nextPct: number) => {
    if (!onScaleChange || !Number.isFinite(nextPct) || nextPct <= 0) {
      return;
    }
    onScaleChange(Math.min(maxScale, Math.max(minScale, nextPct / 100)));
    setZoomOpen(false);
  };

  return (
    <footer className="flex h-8 items-center gap-4 border-t bg-background px-3 text-xs text-muted-foreground">
      {cursor !== undefined && (
        <span className="w-28 tabular-nums">
          {cursor ? `x: ${Math.round(cursor.x)} y: ${Math.round(cursor.y)}` : ''}
        </span>
      )}
      {imageSize && imageSize.width > 0 && (
        <span>
          {imageSize.width} × {imageSize.height}
        </span>
      )}
      {onScaleChange ? (
        <Popover open={zoomOpen} onOpenChange={handleZoomOpenChange}>
          <Hint label={t('annotate.zoomLevel')}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="rounded px-1 tabular-nums hover:bg-muted hover:text-foreground"
              >
                {pct}%
              </button>
            </PopoverTrigger>
          </Hint>
          <PopoverContent side="top" align="start" className="w-52 p-2">
            <div className="grid grid-cols-3 gap-1">
              {presets.map(p => (
                <Button
                  key={p}
                  type="button"
                  variant={p === pct ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-7 px-1 text-xs tabular-nums"
                  onClick={() => applyZoom(p)}
                >
                  {p}%
                </Button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-1">
              <NumberInput
                aria-label={t('annotate.zoomCustom')}
                spinnerSize="sm"
                wrapperClassName="flex-1"
                className="h-7 text-xs"
                min={minPct}
                max={maxPct}
                step={5}
                value={zoomDraft}
                onChange={e => setZoomDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyZoom(Number.parseFloat(zoomDraft));
                  }
                }}
              />
              <span>%</span>
              <Button
                type="button"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => applyZoom(Number.parseFloat(zoomDraft))}
              >
                {t('annotate.zoomApply')}
              </Button>
            </div>
            {onFitToScreen && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-1 h-7 w-full justify-start px-2 text-xs"
                onClick={() => {
                  setZoomOpen(false);
                  onFitToScreen();
                }}
              >
                {t('annotate.fitToScreen')}
              </Button>
            )}
          </PopoverContent>
        </Popover>
      ) : (
        <span className="tabular-nums">{pct}%</span>
      )}
      <span>
        {annotationCount} {t('annotate.objects.title')}
      </span>
      {sampleStatus && <span>{sampleStatus}</span>}
    </footer>
  );
}

export default memo(EditorFooter);
