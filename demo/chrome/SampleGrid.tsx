import {Film} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import type {AnnotationRow, Sample} from '@cvprun/labeling-2d';

export interface SampleGridProps {
  samples: readonly Sample[];
  thumbnails: Readonly<Record<string, string>>;
  annotations: Readonly<Record<string, readonly AnnotationRow[]>>;
  onOpenSample: (sampleId: string) => void;
}

/** 샘플 목록: 썸네일(이미지) 또는 동영상 표시 · 이름 · 라벨 수. 고르면 편집기로 연다. */
export default function SampleGrid({
  samples,
  thumbnails,
  annotations,
  onOpenSample,
}: SampleGridProps) {
  const {t} = useTranslation();
  return (
    <section className="flex-1 overflow-y-auto p-4" aria-label={t('samples.title')}>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
        {samples.map(sample => {
          const thumbnail = thumbnails[sample.id];
          const count = annotations[sample.id]?.length ?? 0;
          return (
            <li key={sample.id}>
              <button
                type="button"
                onClick={() => onOpenSample(sample.id)}
                className="flex w-full flex-col overflow-hidden rounded-lg border bg-card text-left hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex aspect-video items-center justify-center bg-muted">
                  {thumbnail ? (
                    <img src={thumbnail} alt="" className="size-full object-contain" />
                  ) : (
                    <Film className="size-8 text-muted-foreground" aria-hidden />
                  )}
                </span>
                <span className="truncate px-2 pt-1.5 text-sm font-medium">
                  {sample.name}
                </span>
                <span className="px-2 pb-1.5 text-xs text-muted-foreground">
                  {sample.sample_type === 'video' ? `${t('samples.video')} · ` : ''}
                  {t('samples.labels', {count})}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
