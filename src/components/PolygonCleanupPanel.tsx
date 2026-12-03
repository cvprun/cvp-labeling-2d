import {Check, TriangleAlert, X} from 'lucide-react';

import {Button} from '@/ui/button';
import {Checkbox} from '@/ui/checkbox';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import ParameterSlider from '@/components/ParameterSlider';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {AngleSnap, CleanupMode, CleanupStats} from '@/lib/polygon-cleanup';

interface PolygonCleanupPanelProps {
  mode: CleanupMode;
  onModeChange: (mode: CleanupMode) => void;
  tolerance: number;
  onToleranceChange: (tolerance: number) => void;
  angleSnap: AngleSnap;
  onAngleSnapChange: (angleSnap: AngleSnap) => void;
  /** Totals over every selected shape, or null when nothing is selected. */
  stats: CleanupStats | null;
  /** How many polygons the run would touch. */
  targetCount: number;
  /** Any target belongs to a video track (changing vertex counts breaks
   *  interpolation, which the labeler should know before applying). */
  hasTrackTargets?: boolean;
  /** Whether a mask→polygon conversion opens this panel on its result. Omit the
   *  handler to hide the preference entirely. */
  autoOpen?: boolean;
  onAutoOpenChange?: (value: boolean) => void;
  onApply: () => void;
  onClose: () => void;
}

/**
 * Vertex cleanup controls (non-modal).
 *
 * Floats over the canvas and leaves pan and zoom alone, for the same reason
 * `AutoLabelReviewPanel` does: the whole point is watching the preview change
 * as the tolerance moves, and a modal would cover the thing being judged.
 */
export default function PolygonCleanupPanel({
  mode,
  onModeChange,
  tolerance,
  onToleranceChange,
  angleSnap,
  onAngleSnapChange,
  stats,
  targetCount,
  hasTrackTargets = false,
  autoOpen = true,
  onAutoOpenChange,
  onApply,
  onClose,
}: PolygonCleanupPanelProps) {
  const {t} = useEditorI18n();

  return (
    <div
      className="bg-background/95 pointer-events-auto absolute top-3 right-3 z-20 flex w-72 flex-col gap-3 rounded-lg border p-3 shadow-lg backdrop-blur"
      data-testid="polygon-cleanup-panel"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{t('annotate.cleanup.title')}</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={t('annotate.cleanup.close')}
          onClick={onClose}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">{t('annotate.cleanup.mode')}</Label>
        <Select
          value={mode}
          onValueChange={value => onModeChange(value as CleanupMode)}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="simplify">
              {t('annotate.cleanup.modeSimplify')}
            </SelectItem>
            <SelectItem value="regularize">
              {t('annotate.cleanup.modeRegularize')}
            </SelectItem>
          </SelectContent>
        </Select>
        <p className="text-muted-foreground text-xs">
          {mode === 'regularize'
            ? t('annotate.cleanup.modeRegularizeHint')
            : t('annotate.cleanup.modeSimplifyHint')}
        </p>
      </div>

      <ParameterSlider
        label={t('annotate.cleanup.tolerance')}
        value={tolerance}
        min={0.1}
        max={10}
        step={0.1}
        precision={1}
        unit="px"
        onChange={onToleranceChange}
      />

      {mode === 'regularize' && (
        <div className="space-y-1.5">
          <Label className="text-xs">{t('annotate.cleanup.angleSnap')}</Label>
          <Select
            value={angleSnap}
            onValueChange={value => onAngleSnapChange(value as AngleSnap)}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="off">{t('annotate.cleanup.angleSnapOff')}</SelectItem>
              <SelectItem value="right">
                {t('annotate.cleanup.angleSnapRight')}
              </SelectItem>
              <SelectItem value="octant">
                {t('annotate.cleanup.angleSnapOctant')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {stats && (
        <p className="text-xs tabular-nums" role="status">
          {t('annotate.cleanup.vertexCount', {
            before: stats.before,
            after: stats.after,
          })}
        </p>
      )}

      {stats?.fellBack && (
        <p className="text-muted-foreground flex gap-1.5 text-xs">
          <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
          {t('annotate.cleanup.fellBack')}
        </p>
      )}

      {hasTrackTargets && (
        <p className="text-muted-foreground flex gap-1.5 text-xs" role="alert">
          <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
          {t('annotate.cleanup.trackWarning')}
        </p>
      )}

      {onAutoOpenChange && (
        <label className="flex items-center gap-2 text-xs">
          <Checkbox
            checked={autoOpen}
            onCheckedChange={checked => onAutoOpenChange(checked === true)}
          />
          {t('annotate.cleanup.autoOpen')}
        </label>
      )}

      <Button type="button" size="sm" disabled={targetCount === 0} onClick={onApply}>
        <Check className="mr-1.5 h-3.5 w-3.5" />
        {t('annotate.cleanup.apply')}
      </Button>
    </div>
  );
}
