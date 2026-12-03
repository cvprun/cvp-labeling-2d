import {ExternalLink, Info, Loader2, Lock, Network, PencilRuler} from 'lucide-react';

import ColorPicker from '@/components/ColorPicker';
import Hint from '@/ui/Hint';
import CharCount from '@/ui/CharCount';
import {Alert, AlertDescription} from '@/ui/alert';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {GEOMETRY_I18N_KEYS, GEOMETRY_ICONS} from '@/constants/datasetIcons';
import {CLASS_NAME_MAX} from '@/constants/datasets';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {SkeletonSettings} from '@/lib/keypoint-skeleton';
import {submitOnEnter} from '@/lib/submit-on-enter';
import {cn} from '@/ui/cn';
import type {ClassGeometryType, KeypointPreset} from '@/types/dataset';

const HOTKEY_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

// 허용 도형(allowedGeometries)이 항상 전달되므로 이 목록은 폴백용. 2D 편집기의
// geometry 를 합리적 순서로 나열한다.
const GEOMETRY_TYPES: readonly ClassGeometryType[] = [
  'any',
  'rectangle',
  'rotated_rectangle',
  'polygon',
  'polyline',
  'point',
  'keypoints',
  'ellipse',
  'bitmap',
  'classification',
];

interface ClassEditorDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  mode?: 'create' | 'edit';
  name?: string;
  color?: string;
  geometryType?: ClassGeometryType;
  /** Geometries the dataset modality permits; defaults to all when omitted. */
  allowedGeometries?: readonly ClassGeometryType[];
  hotkey?: string | null;
  /** Digit hotkeys (0-9) already taken by other classes in the project. */
  usedHotkeys?: string[];
  onNameChange?: (v: string) => void;
  onColorChange?: (v: string) => void;
  onGeometryTypeChange?: (v: ClassGeometryType) => void;
  onHotkeyChange?: (v: string) => void;
  /** Disable the geometry selector (e.g. when the shape is dictated by a tool). */
  lockGeometry?: boolean;
  /**
   * Edit mode: the geometries this class may move to without contradicting its
   * annotations (see `editableGeometries` in `lib/class-geometry`). Omitted,
   * the geometry stays locked once the class exists.
   */
  editableGeometries?: ClassGeometryType[];
  /** Edit mode: annotation count per geometry in this class, shown under the select. */
  geometryUsage?: Partial<Record<string, number>> | null;
  /** Project keypoint presets available for keypoint classes. */
  keypointPresets?: KeypointPreset[];
  /** Currently chosen skeleton preset id (only for keypoint geometries). */
  selectedPresetId?: string | null;
  onSelectPreset?: (id: string | null) => void;
  /** Opens the graphical skeleton preset editor. */
  onManagePresets?: () => void;
  /**
   * Skeleton snapshot stored on the class (edit mode only). Rendered read-only
   * from the class's own settings, so it shows even if the source preset is gone.
   */
  skeleton?: SkeletonSettings | null;
  /**
   * Id of the source preset when it still exists (edit mode only); enables the
   * "open preset" link. Null when the preset was deleted.
   */
  existingPresetId?: string | null;
  /** Navigates to the source preset's editor page. */
  onOpenPreset?: (presetId: string) => void;
  onSubmit?: () => void;
  isSubmitting?: boolean;
}

export default function ClassEditorDialog({
  open = false,
  onOpenChange,
  mode = 'create',
  name = '',
  color = '#007AFF',
  geometryType = 'rectangle',
  allowedGeometries,
  hotkey = '',
  usedHotkeys = [],
  onNameChange,
  onColorChange,
  onGeometryTypeChange,
  onHotkeyChange,
  lockGeometry = false,
  editableGeometries,
  geometryUsage = null,
  keypointPresets = [],
  selectedPresetId = null,
  onSelectPreset,
  onManagePresets,
  skeleton = null,
  existingPresetId = null,
  onOpenPreset,
  onSubmit,
  isSubmitting = false,
}: ClassEditorDialogProps) {
  const {t} = useEditorI18n();

  // The skeleton preset is frozen once a class exists, and so is the geometry
  // unless the caller says which changes the class's annotations still fit —
  // any other change would leave labels contradicting their class.
  const isEdit = mode === 'edit';
  const geometryChangeable = isEdit && editableGeometries !== undefined;

  // Restrict the geometry options to those the dataset modality allows — in
  // edit mode, to those the existing annotations allow.
  const geometryOptions =
    (geometryChangeable ? editableGeometries : undefined) ??
    allowedGeometries ??
    GEOMETRY_TYPES;
  const geometryDisabled =
    lockGeometry || (isEdit && (!geometryChangeable || geometryOptions.length <= 1));

  // "Polygon 794, Rectangle 3" — what the geometry choices are based on.
  const usageSummary = Object.entries(geometryUsage ?? {})
    .filter(([, count]) => (count ?? 0) > 0)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
    .map(([geometry, count]) =>
      t('classManager.geometryUsageItem', {
        geometry: t(GEOMETRY_I18N_KEYS[geometry as ClassGeometryType]),
        count,
      })
    )
    .join(', ');

  const isKeypoint = geometryType === 'keypoints';
  // 2D 키포인트 클래스에는 2D 프리셋만 맞는다.
  const compatiblePresets = keypointPresets.filter(p => p.dimensions === 2);
  const selectedPreset = compatiblePresets.find(p => p.id === selectedPresetId);

  const title =
    mode === 'edit' ? t('classManager.editTitle') : t('classManager.createTitle');
  const description =
    mode === 'edit'
      ? t('classManager.editDescription')
      : t('classManager.createDescription');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {isEdit && (
          <Alert variant="warning">
            {geometryChangeable && !isKeypoint ? <Info /> : <Lock />}
            <AlertDescription>
              {isKeypoint
                ? t('classManager.lockedNoticeWithPreset')
                : geometryChangeable
                  ? t('classManager.geometryChangeNotice')
                  : t('classManager.lockedNotice')}
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-4">
          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="class-name">{t('classManager.name')}</Label>
            <Input
              id="class-name"
              value={name}
              onChange={e => onNameChange?.(e.target.value)}
              placeholder={t('classManager.namePlaceholder')}
              maxLength={CLASS_NAME_MAX}
              aria-describedby="class-name-count"
              onKeyDown={event =>
                submitOnEnter(event, onSubmit, {disabled: isSubmitting})
              }
            />
            <CharCount id="class-name-count" value={name} max={CLASS_NAME_MAX} />
          </div>

          {/* Color */}
          <div className="space-y-1.5">
            <Label>{t('classManager.color')}</Label>
            <ColorPicker
              value={color}
              onChange={v => onColorChange?.(v)}
              label={t('classManager.color')}
            />
          </div>

          {/* Geometry type */}
          <div className="space-y-1.5">
            <Label htmlFor="class-geometry">{t('classManager.geometry')}</Label>
            <Select
              value={geometryType}
              onValueChange={v => onGeometryTypeChange?.(v as ClassGeometryType)}
              disabled={geometryDisabled}
            >
              <SelectTrigger id="class-geometry">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {geometryOptions.map(gt => {
                  const Icon = GEOMETRY_ICONS[gt];
                  return (
                    <SelectItem key={gt} value={gt}>
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        {t(GEOMETRY_I18N_KEYS[gt])}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {geometryChangeable && !isKeypoint && geometryUsage && (
              <p
                className="text-xs text-muted-foreground"
                data-testid="class-geometry-usage"
              >
                {usageSummary
                  ? t('classManager.geometryUsage', {summary: usageSummary})
                  : t('classManager.geometryUsageNone')}
              </p>
            )}
          </div>

          {/* Keypoint skeleton — read-only once a class exists. Rendered from the
              class's own settings snapshot, so it survives the source preset
              being renamed or deleted. */}
          {isKeypoint && isEdit && (
            <div className="space-y-1.5">
              <Label>{t('classManager.skeletonPreset')}</Label>
              <div className="flex items-center justify-between gap-2 rounded-md border border-input bg-muted/40 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <Network className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">
                    {skeleton?.presetName ?? t('classManager.skeletonPresetUnknown')}
                  </span>
                </span>
                {existingPresetId && (
                  <button
                    type="button"
                    onClick={() => onOpenPreset?.(existingPresetId)}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {t('classManager.openPreset')}
                  </button>
                )}
              </div>
              {skeleton && (
                <p className="text-xs text-muted-foreground">
                  {t('keypointPresets.jointCount', {count: skeleton.nodes.length})}
                  {' · '}
                  {t('keypointPresets.boneCount', {count: skeleton.edges.length})}
                </p>
              )}
            </div>
          )}

          {isKeypoint && !isEdit && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="class-skeleton-preset">
                  {t('classManager.skeletonPreset')}
                </Label>
                {/* 프리셋 관리 화면이 없는 host(데모 앱)는 링크를 주지 않는다. */}
                {onManagePresets && (
                  <button
                    type="button"
                    onClick={onManagePresets}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <PencilRuler className="h-3.5 w-3.5" />
                    {t('classManager.manageSkeletonPresets')}
                  </button>
                )}
              </div>
              {compatiblePresets.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                  {t('classManager.noSkeletonPresets')}
                </p>
              ) : (
                <>
                  <Select
                    value={selectedPresetId ?? ''}
                    onValueChange={v => onSelectPreset?.(v || null)}
                  >
                    <SelectTrigger id="class-skeleton-preset">
                      <SelectValue
                        placeholder={t('classManager.skeletonPresetPlaceholder')}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {compatiblePresets.map(p => (
                        <SelectItem key={p.id} value={p.id}>
                          <span className="flex items-center gap-2">
                            <Network className="h-4 w-4 text-muted-foreground" />
                            {p.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedPreset && (
                    <p className="text-xs text-muted-foreground">
                      {t('keypointPresets.jointCount', {
                        count: selectedPreset.nodes.length,
                      })}
                      {' · '}
                      {t('keypointPresets.boneCount', {
                        count: selectedPreset.edges.length,
                      })}
                    </p>
                  )}
                </>
              )}
              <p className="text-xs text-muted-foreground">
                {t('classManager.skeletonPresetHint')}
              </p>
            </div>
          )}

          {/* Hotkey (optional) — pick a single 0-9 digit; taken digits are
              disabled, and clicking the active one clears it. */}
          <div className="space-y-1.5">
            <Label>{t('classManager.hotkey')}</Label>
            <div className="grid grid-cols-10 gap-1">
              {HOTKEY_DIGITS.map(digit => {
                const selected = hotkey === digit;
                const taken = !selected && usedHotkeys.includes(digit);
                return (
                  <Hint
                    key={digit}
                    label={taken ? t('classManager.hotkeyTaken') : undefined}
                  >
                    <button
                      type="button"
                      disabled={taken}
                      aria-pressed={selected}
                      onClick={() => onHotkeyChange?.(selected ? '' : digit)}
                      className={cn(
                        'flex h-9 select-none items-center justify-center rounded-md border border-b-[3px] font-mono text-sm font-semibold shadow-sm transition-all',
                        selected
                          ? 'translate-y-px border-b border-primary bg-primary text-primary-foreground'
                          : taken
                            ? 'cursor-not-allowed border-border bg-muted/40 text-muted-foreground/40 shadow-none'
                            : 'border-border bg-background text-foreground hover:bg-accent active:translate-y-px active:border-b'
                      )}
                    >
                      {digit}
                    </button>
                  </Hint>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange?.(false)}
            disabled={isSubmitting}
          >
            {t('classManager.cancel')}
          </Button>
          <Button onClick={onSubmit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('classManager.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
