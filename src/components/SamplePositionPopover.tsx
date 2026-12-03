import {memo, useState} from 'react';

import {ChevronDown, ImageIcon} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {Popover, PopoverContent, PopoverTrigger} from '@/ui/popover';
import {
  SAMPLE_STATUS_ICONS,
  SAMPLE_STATUS_TEXT_CLASSES,
} from '@/constants/datasetIcons';
import {useSampleThumbnailUrl} from '@/host/hooks';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {Sample, SampleStatus} from '@/types/dataset';

/** How many neighbours to reveal on each side initially, and per "load more". */
const INITIAL_RADIUS = 5;
const LOAD_STEP = 10;

const STATUS_I18N_KEYS: Record<
  SampleStatus,
  | 'sampleGallery.statusUnlabeled'
  | 'sampleGallery.statusInProgress'
  | 'sampleGallery.statusLabeled'
  | 'sampleGallery.statusReviewed'
> = {
  unlabeled: 'sampleGallery.statusUnlabeled',
  in_progress: 'sampleGallery.statusInProgress',
  labeled: 'sampleGallery.statusLabeled',
  reviewed: 'sampleGallery.statusReviewed',
};

interface SamplePositionPopoverProps {
  samples: Sample[];
  currentIndex: number;
  datasetId?: string;
  /** Position label shown on the trigger, e.g. "3 / 20". */
  label: string;
  onSelect: (id: string) => void;
}

/**
 * 작은 썸네일 한 칸. 미리보기가 없는 종류(동영상 등)나 아직 받는 중이면 아이콘으로
 * 남는다. 크기는 감싸는 쪽이 정한다.
 */
function SampleThumb({
  sample,
  datasetId,
  className,
}: {
  sample: Sample;
  datasetId?: string;
  className?: string;
}) {
  // 썸네일이 없는 종류는 host 가 null 을 준다.
  const blobUrl = useSampleThumbnailUrl(datasetId ? sample : null, 64);
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded bg-muted',
        className
      )}
    >
      {blobUrl ? (
        <img
          src={blobUrl}
          alt=""
          loading="lazy"
          draggable={false}
          className="h-full w-full object-cover"
        />
      ) : (
        <ImageIcon className="h-4 w-4 text-muted-foreground" />
      )}
    </span>
  );
}

/** A single sample row: thumbnail, name, and status. */
function SampleRow({
  sample,
  index,
  datasetId,
  isCurrent,
  onSelect,
}: {
  sample: Sample;
  index: number;
  datasetId?: string;
  isCurrent: boolean;
  onSelect: (id: string) => void;
}) {
  const {t} = useEditorI18n();
  const StatusIcon = SAMPLE_STATUS_ICONS[sample.status];

  return (
    <button
      type="button"
      onClick={() => onSelect(sample.id)}
      aria-current={isCurrent}
      className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left ${
        isCurrent ? 'bg-primary/10 ring-1 ring-inset ring-primary' : 'hover:bg-accent'
      }`}
    >
      <span className="w-6 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
        {index + 1}
      </span>
      <SampleThumb sample={sample} datasetId={datasetId} className="h-9 w-9" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium">{sample.name}</span>
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <StatusIcon
            className={`h-3 w-3 shrink-0 ${SAMPLE_STATUS_TEXT_CLASSES[sample.status]}`}
          />
          {t(STATUS_I18N_KEYS[sample.status])}
        </span>
      </span>
    </button>
  );
}

/**
 * 현재 샘플을 보여 주는 단추 — 썸네일 · 파일 이름 · 위치(`3 / 20`) · 펼침 화살표 —
 * 를 누르면 앞뒤 샘플 목록(이름 + 라벨링 상태)이 열린다. 처음엔 ±5개, "더 보기"로 어느
 * 쪽이든 늘린다.
 *
 * 테두리 있는 단추 꼴과 화살표가 "누를 수 있다"를 말한다. 글자(이름 · 위치)가 보이는
 * 단추라 `aria-label` 은 붙이지 않고, 무엇이 열리는지는 툴팁이 설명한다.
 */
function SamplePositionPopover({
  samples,
  currentIndex,
  datasetId,
  label,
  onSelect,
}: SamplePositionPopoverProps) {
  const {t} = useEditorI18n();
  const [open, setOpen] = useState(false);
  const [before, setBefore] = useState(INITIAL_RADIUS);
  const [after, setAfter] = useState(INITIAL_RADIUS);

  // Selecting a sample navigates away and closes the popover, so the window only
  // needs resetting when it (re)opens — done in onOpenChange below.
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setBefore(INITIAL_RADIUS);
      setAfter(INITIAL_RADIUS);
    }
  };

  const current = samples[currentIndex];
  const start = Math.max(0, currentIndex - before);
  const end = Math.min(samples.length - 1, currentIndex + after);
  const hasMoreBefore = start > 0;
  const hasMoreAfter = end < samples.length - 1;

  const handleSelect = (id: string) => {
    setOpen(false);
    onSelect(id);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Hint label={t('annotate.navigation.jumpTo')}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 max-w-72 gap-1.5 px-1.5 font-normal"
          >
            {current && (
              <SampleThumb sample={current} datasetId={datasetId} className="h-6 w-6" />
            )}
            {current && (
              <span className="hidden min-w-0 truncate text-xs sm:inline">
                {current.name}
              </span>
            )}
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {label}
            </span>
            <ChevronDown className="shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-72 p-1.5">
        {hasMoreBefore && (
          <button
            type="button"
            onClick={() => setBefore(b => b + LOAD_STEP)}
            className="mb-1 w-full rounded px-2 py-1 text-center text-[11px] text-muted-foreground hover:bg-accent"
          >
            {t('sampleGallery.loadMore')}
          </button>
        )}
        <div className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
          {samples.slice(start, end + 1).map((s, i) => (
            <SampleRow
              key={s.id}
              sample={s}
              index={start + i}
              datasetId={datasetId}
              isCurrent={start + i === currentIndex}
              onSelect={handleSelect}
            />
          ))}
        </div>
        {hasMoreAfter && (
          <button
            type="button"
            onClick={() => setAfter(a => a + LOAD_STEP)}
            className="mt-1 w-full rounded px-2 py-1 text-center text-[11px] text-muted-foreground hover:bg-accent"
          >
            {t('sampleGallery.loadMore')}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default memo(SamplePositionPopover);
