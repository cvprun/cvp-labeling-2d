import {useState} from 'react';

import {Loader2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {sampleFiles, sampleUrl, type DemoSampleSet} from '~/intake/demo-samples';

export interface SamplePickerProps {
  sets: readonly DemoSampleSet[];
  /** 묶음을 받아 넣는다. 끝날 때까지 카드가 도는 표시를 보이고 다른 카드를 막는다. */
  onPick: (set: DemoSampleSet) => Promise<void>;
}

/** 빈 화면의 "샘플로 해 보기"(한 줄): 묶음마다 미리보기 · 이름 · 설명 · 크기 카드와 출처 링크. */
export default function SamplePicker({sets, onPick}: SamplePickerProps) {
  const {t, i18n} = useTranslation();
  const [loading, setLoading] = useState<string | null>(null);
  const size = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  });

  const pick = (set: DemoSampleSet) => {
    setLoading(set.id);
    void onPick(set).finally(() => setLoading(null));
  };

  return (
    <section
      aria-labelledby="demo-samples-title"
      className="flex w-full flex-col gap-3"
    >
      <h2
        id="demo-samples-title"
        className="text-center text-sm font-medium text-muted-foreground"
      >
        {t('demoSamples.title')}
      </h2>
      {/* 한 줄에 세 장 너비로 놓는다. 묶음이 셋보다 적어도 카드 너비는 같고 가운데에 모인다. */}
      <ul className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
        {sets.map(set => (
          <li
            key={set.id}
            className="flex flex-col overflow-hidden rounded-lg border bg-card break-keep text-card-foreground sm:w-[calc((100%-1.5rem)/3)]"
          >
            <button
              type="button"
              disabled={loading !== null}
              aria-busy={loading === set.id}
              onClick={() => pick(set)}
              className="flex flex-1 cursor-pointer flex-col text-left transition-colors hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-60"
            >
              <img
                src={sampleUrl(set.thumb)}
                alt=""
                loading="lazy"
                className="h-28 w-full bg-muted object-cover"
              />
              <span className="flex flex-col gap-1 p-3">
                <span className="flex items-center gap-2 text-sm font-medium">
                  {set.name}
                  {loading === set.id && (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  )}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`demoSamples.sets.${set.id}`)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {loading === set.id
                    ? t('demoSamples.loading')
                    : [
                        t('demoSamples.size', {
                          count: sampleFiles(set).length,
                          size: size.format(set.bytes / 1_000_000),
                        }),
                        set.labels
                          ? t('demoSamples.labels', {count: set.labels})
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </span>
              </span>
            </button>
            <a
              href={set.source}
              target="_blank"
              rel="noreferrer"
              className="border-t px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              {t('demoSamples.source', {license: set.license})}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
