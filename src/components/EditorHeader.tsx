import {memo} from 'react';

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  FileJson,
  Film,
  Grid3x3,
  Keyboard,
  Redo2,
  Save,
  SkipBack,
  SkipForward,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {ButtonGroup} from '@/ui/button-group';
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/ui/tooltip';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {Sample, SampleStatus} from '@/types/dataset';

import SamplePositionPopover from '@/components/SamplePositionPopover';
import SampleStatusGroup from '@/components/SampleStatusGroup';

type SaveState = 'clean' | 'dirty' | 'saving' | 'saved';

interface EditorHeaderProps {
  title?: string;
  saveState?: SaveState;
  canUndo?: boolean;
  canRedo?: boolean;
  hasPrevious?: boolean;
  hasNext?: boolean;
  position?: string;
  /** Full sample list of the dataset, powering the jump-to preview popover. */
  samples?: Sample[];
  currentIndex?: number;
  datasetId?: string;
  onSelectSample?: (id: string) => void;
  showGrid?: boolean;
  isVideo?: boolean;
  currentFrame?: number;
  totalFrames?: number;
  fps?: number;
  status?: SampleStatus;
  onStatusChange?: (status: SampleStatus) => void;
  onShowShortcuts?: () => void;
  /** Opens the raw `.cvp.json` preview popover for the current sample. */
  onShowRawData?: () => void;
  /** When set, shows a "clone objects from previous sample" button. */
  onCloneFromPrevious?: () => void;
  /** 샘플 목록으로 돌아간다. 없으면 단추도 없다. */
  onBack?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onSave?: () => void;
  /** 저장을 막는다(잠긴 데이터셋). 까닭은 편집기 위의 안내 띠가 보인다. */
  saveDisabled?: boolean;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onFitToScreen?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onToggleGrid?: () => void;
  onFrameChange?: (frame: number) => void;
}

function EditorHeader({
  title,
  saveState = 'clean',
  canUndo = false,
  canRedo = false,
  hasPrevious = false,
  hasNext = false,
  position,
  samples,
  currentIndex = -1,
  datasetId,
  onSelectSample,
  showGrid = false,
  isVideo = false,
  currentFrame = 0,
  totalFrames = 0,
  fps = 30,
  status,
  onStatusChange,
  onShowShortcuts,
  onShowRawData,
  onCloneFromPrevious,
  onBack,
  onUndo,
  onRedo,
  onSave,
  saveDisabled = false,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onPrevious,
  onNext,
  onToggleGrid,
  onFrameChange,
}: EditorHeaderProps) {
  const {t} = useEditorI18n();

  const saveLabel =
    saveState === 'saving'
      ? t('annotate.saving')
      : saveState === 'saved'
        ? t('annotate.saved')
        : saveState === 'dirty'
          ? t('annotate.unsavedChanges')
          : t('annotate.save');

  return (
    <TooltipProvider delayDuration={300}>
      <header className="flex h-12 items-center gap-2 border-b bg-background px-3">
        {/* 왼쪽 묶음 — 돌아가기 | 상태 | 샘플 이동. 돌아가기는 글자 없는 ghost 단추 하나고
            샘플 이동은 테두리 있는 묶음이라, 같은 화살표라도 서로 헷갈리지 않는다. */}
        {onBack && (
          <>
            <Hint label={t('annotate.back')}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={t('annotate.back')}
                onClick={onBack}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Hint>
            <div className="h-6 w-px bg-border" />
          </>
        )}

        {status && onStatusChange && (
          <SampleStatusGroup value={status} onChange={onStatusChange} />
        )}

        <ButtonGroup className="min-w-0">
          <Hint label={t('annotate.navigation.previous')}>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.navigation.previous')}
              onClick={onPrevious}
              disabled={!hasPrevious}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </Hint>
          {samples && samples.length > 0 && currentIndex >= 0 && onSelectSample ? (
            <SamplePositionPopover
              samples={samples}
              currentIndex={currentIndex}
              datasetId={datasetId}
              label={position ?? ''}
              onSelect={onSelectSample}
            />
          ) : (
            (title || position) && (
              <span className="inline-flex h-8 min-w-0 items-center gap-1.5 border border-input px-2 text-xs">
                {title && <span className="truncate">{title}</span>}
                {position && (
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {position}
                  </span>
                )}
              </span>
            )
          )}
          <Hint label={t('annotate.navigation.next')}>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.navigation.next')}
              onClick={onNext}
              disabled={!hasNext}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </Hint>
        </ButtonGroup>

        {isVideo && (
          <div className="ml-3 flex items-center gap-1">
            <Film className="h-4 w-4 text-muted-foreground" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.frameFirst')}
              onClick={() => onFrameChange?.(0)}
            >
              <SkipBack className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.framePrev')}
              onClick={() => onFrameChange?.(Math.max(0, currentFrame - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <NumberInput
              spinnerSize="sm"
              wrapperClassName="w-20"
              value={currentFrame}
              min={0}
              max={Math.max(0, totalFrames - 1)}
              onChange={e => {
                const next = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(next)) onFrameChange?.(next);
              }}
              className="h-8 text-center text-xs"
            />
            <span className="text-xs text-muted-foreground">
              / {Math.max(0, totalFrames - 1)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.frameNext')}
              onClick={() =>
                onFrameChange?.(
                  Math.min(Math.max(0, totalFrames - 1), currentFrame + 1)
                )
              }
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.frameLast')}
              onClick={() => onFrameChange?.(Math.max(0, totalFrames - 1))}
            >
              <SkipForward className="h-4 w-4" />
            </Button>
            <span className="ml-1 text-xs text-muted-foreground">{fps} fps</span>
          </div>
        )}

        <div className="flex-1" />

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.zoomOut')}
            onClick={onZoomOut}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={onFitToScreen}
          >
            {t('annotate.fitToScreen')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.zoomIn')}
            onClick={onZoomIn}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>

        {onCloneFromPrevious && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={t('annotate.help.clonePrev')}
                onClick={onCloneFromPrevious}
              >
                <CopyPlus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{`${t('annotate.help.clonePrev')} (Ctrl+Shift+V)`}</TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={showGrid ? 'default' : 'ghost'}
              size="icon"
              className="h-8 w-8"
              aria-label={t('annotate.grid.toggle')}
              onClick={onToggleGrid}
            >
              <Grid3x3 className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('annotate.grid.toggle')}</TooltipContent>
        </Tooltip>

        {onShowShortcuts && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={t('annotate.shortcuts.button')}
                onClick={onShowShortcuts}
              >
                <Keyboard className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{`${t('annotate.shortcuts.button')} (?)`}</TooltipContent>
          </Tooltip>
        )}

        {onShowRawData && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={t('annotate.rawData.button')}
                onClick={onShowRawData}
              >
                <FileJson className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t('annotate.rawData.button')}</TooltipContent>
          </Tooltip>
        )}

        <div className="mx-2 h-6 w-px bg-border" />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={t('annotate.undo')}
          onClick={onUndo}
          disabled={!canUndo}
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={t('annotate.redo')}
          onClick={onRedo}
          disabled={!canRedo}
        >
          <Redo2 className="h-4 w-4" />
        </Button>

        <Button
          type="button"
          variant={saveState === 'dirty' ? 'default' : 'outline'}
          size="sm"
          className="ml-2 h-8"
          onClick={onSave}
          disabled={saveDisabled || saveState === 'saving' || saveState === 'clean'}
        >
          <Save className="mr-1 h-3.5 w-3.5" />
          {saveLabel}
        </Button>
      </header>
    </TooltipProvider>
  );
}

export default memo(EditorHeader);
