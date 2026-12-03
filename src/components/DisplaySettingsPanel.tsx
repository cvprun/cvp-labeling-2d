import {memo, type ComponentType, type ReactNode} from 'react';

import {Frame, Layers, Palette} from 'lucide-react';

import {Slider} from '@/ui/slider';
import {Switch} from '@/ui/switch';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import {useAnnotationEditor} from '@/store/annotation-editor';

/** Heading (icon + title) over a divided list of rows. Matches the other sidebar
 *  tabs' flat look (no card); the section icon anchors each group visually. */
function SettingsSection({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{className?: string}>;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1 border-t border-border/60 pt-3 first:border-t-0 first:pt-0">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        {title}
      </h3>
      <div className="flex flex-col divide-y divide-border/60">{children}</div>
    </section>
  );
}

/**
 * One setting per row: label, a short description, then its control. In the
 * narrow sidebar the control never fits beside the label, so wide controls
 * (sliders, segmented pickers) stack under it and only a lone switch stays on
 * the same line. Every row carries a hint so the list keeps an even density.
 */
function SettingRow({
  label,
  hint,
  control,
  compact,
}: {
  label: string;
  hint: string;
  control: ReactNode;
  /** Control is narrow (a switch) — keep it beside the label. */
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex py-2.5',
        compact ? 'items-center justify-between gap-4' : 'flex-col gap-2'
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium leading-5">{label}</p>
        <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{hint}</p>
      </div>
      <div
        className={cn(
          'flex items-center gap-3',
          compact ? 'shrink-0' : 'w-full justify-end'
        )}
      >
        {control}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <SettingRow
      compact
      label={label}
      hint={hint}
      control={
        <Switch
          checked={checked}
          aria-label={label}
          onCheckedChange={onCheckedChange}
        />
      }
    />
  );
}

/** Slider with the current value echoed after it. */
function SliderRow({
  label,
  hint,
  display,
  values,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  hint: string;
  display: string;
  values: number[];
  min: number;
  max: number;
  step: number;
  onChange: (values: number[]) => void;
}) {
  return (
    <SettingRow
      label={label}
      hint={hint}
      control={
        <>
          <Slider
            value={values}
            min={min}
            max={max}
            step={step}
            aria-label={label}
            className="flex-1"
            onValueChange={onChange}
          />
          <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
            {display}
          </span>
        </>
      }
    />
  );
}

/**
 * Canvas display preferences shown as a tab in the annotation sidebar — object
 * appearance, overlays and 2D guides stacked in a single scroll. Subscribes to
 * the editor store directly. The enclosing tab panel owns the scroll.
 */
function DisplaySettingsPanel({
  showCommentsToggle = true,
}: {
  showCommentsToggle?: boolean;
}) {
  const {t} = useEditorI18n();
  const objectOpacity = useAnnotationEditor(s => s.objectOpacity);
  const showLabels = useAnnotationEditor(s => s.showLabels);
  const showComments = useAnnotationEditor(s => s.showComments);
  const showRuler = useAnnotationEditor(s => s.showRuler);
  const showCrosshair = useAnnotationEditor(s => s.showCrosshair);
  const fillMode = useAnnotationEditor(s => s.fillMode);
  const colorMode = useAnnotationEditor(s => s.colorMode);
  const setObjectOpacity = useAnnotationEditor(s => s.setObjectOpacity);
  const setShowLabels = useAnnotationEditor(s => s.setShowLabels);
  const setShowComments = useAnnotationEditor(s => s.setShowComments);
  const setShowRuler = useAnnotationEditor(s => s.setShowRuler);
  const setShowCrosshair = useAnnotationEditor(s => s.setShowCrosshair);
  const setFillMode = useAnnotationEditor(s => s.setFillMode);
  const setColorMode = useAnnotationEditor(s => s.setColorMode);

  return (
    <div className="flex flex-col p-3">
      <SettingsSection icon={Palette} title={t('annotate.display.sections.appearance')}>
        <SliderRow
          label={t('annotate.display.opacity')}
          hint={t('annotate.display.opacityHint')}
          display={`${Math.round(objectOpacity * 100)}%`}
          values={[objectOpacity]}
          min={0}
          max={1}
          step={0.05}
          onChange={vals => setObjectOpacity(vals[0] ?? objectOpacity)}
        />
        <ToggleRow
          label={t('annotate.display.outlineOnly')}
          hint={t('annotate.display.outlineOnlyHint')}
          checked={fillMode === 'outline'}
          onCheckedChange={checked => setFillMode(checked ? 'outline' : 'fill')}
        />
        <ToggleRow
          label={t('annotate.display.colorByInstance')}
          hint={t('annotate.display.colorByInstanceHint')}
          checked={colorMode === 'instance'}
          onCheckedChange={checked => setColorMode(checked ? 'instance' : 'class')}
        />
      </SettingsSection>

      <SettingsSection icon={Layers} title={t('annotate.display.sections.overlays')}>
        <ToggleRow
          label={t('annotate.display.labels')}
          hint={t('annotate.display.labelsHint')}
          checked={showLabels}
          onCheckedChange={setShowLabels}
        />
        {/* 코멘트는 host 의 이슈 묶음이 있을 때만 있다. */}
        {showCommentsToggle && (
          <ToggleRow
            label={t('annotate.display.comments')}
            hint={t('annotate.display.commentsHint')}
            checked={showComments}
            onCheckedChange={setShowComments}
          />
        )}
      </SettingsSection>

      <SettingsSection icon={Frame} title={t('annotate.display.sections.guides')}>
        <ToggleRow
          label={t('annotate.display.ruler')}
          hint={t('annotate.display.rulerHint')}
          checked={showRuler}
          onCheckedChange={setShowRuler}
        />
        <ToggleRow
          label={t('annotate.display.crosshair')}
          hint={t('annotate.display.crosshairHint')}
          checked={showCrosshair}
          onCheckedChange={setShowCrosshair}
        />
      </SettingsSection>
    </div>
  );
}

export default memo(DisplaySettingsPanel);
