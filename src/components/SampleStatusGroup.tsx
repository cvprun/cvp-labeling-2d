import {useRef, type KeyboardEvent} from 'react';

import Hint from '@/ui/Hint';
import {
  SAMPLE_STATUS_BADGE_CLASSES,
  SAMPLE_STATUS_ICONS,
} from '@/constants/datasetIcons';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {SampleStatus} from '@/types/dataset';

/** 작업 순서대로 — 미라벨링 → 진행 중 → 라벨링 완료 → 검토 완료. */
const SAMPLE_STATUSES: readonly SampleStatus[] = [
  'unlabeled',
  'in_progress',
  'labeled',
  'reviewed',
];

const STATUS_I18N = {
  unlabeled: 'sampleGallery.status_unlabeled',
  in_progress: 'sampleGallery.status_in_progress',
  labeled: 'sampleGallery.status_labeled',
  reviewed: 'sampleGallery.status_reviewed',
} as const satisfies Record<SampleStatus, string>;

interface SampleStatusGroupProps {
  value: SampleStatus;
  onChange: (status: SampleStatus) => void;
  className?: string;
}

/**
 * 샘플 라벨링 상태를 고르는 아이콘 세그먼트.
 *
 * 네 상태가 작업 순서대로 한 줄에 놓이고 현재 상태만 배지 색으로 칠해지므로, 드롭다운과
 * 달리 열지 않아도 지금 어느 단계인지와 다음 단계가 무엇인지가 함께 보인다. 아이콘뿐이라
 * 이름은 툴팁과 `aria-label` 이 같은 값으로 댄다. 의미는 라디오 묶음이다 — 좌우 화살표로
 * 옮기면 그 자리에서 상태가 바뀐다.
 */
export default function SampleStatusGroup({
  value,
  onChange,
  className,
}: SampleStatusGroupProps) {
  const {t} = useEditorI18n();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = SAMPLE_STATUSES.length - 1;
    const targets: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowDown: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowUp: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    const next = targets[event.key];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    buttons.current[next]?.focus();
    onChange(SAMPLE_STATUSES[next]);
  };

  return (
    <div
      role="radiogroup"
      aria-label={t('sampleGallery.tableStatus')}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md bg-muted p-[3px]',
        className
      )}
    >
      {SAMPLE_STATUSES.map((status, index) => {
        const Icon = SAMPLE_STATUS_ICONS[status];
        const label = t(STATUS_I18N[status]);
        const checked = status === value;
        return (
          <Hint key={status} label={label}>
            <button
              ref={node => {
                buttons.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={label}
              tabIndex={checked ? 0 : -1}
              onClick={() => onChange(status)}
              onKeyDown={event => move(event, index)}
              className={cn(
                'inline-flex h-full min-w-7 items-center justify-center rounded-[5px] px-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                checked
                  ? cn(
                      'shadow-sm',
                      SAMPLE_STATUS_BADGE_CLASSES[status],
                      // 미라벨링 배지는 테두리뿐이라 묶음의 회색 바탕 위에서 안 보인다.
                      status === 'unlabeled' && 'bg-background'
                    )
                  : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          </Hint>
        );
      })}
    </div>
  );
}
