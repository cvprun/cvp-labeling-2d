import {Download, ExternalLink, FilePlus, Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import type {Sample} from '@cvprun/labeling-2d';

import {setTheme, THEMES, useTheme, type Theme} from '~/chrome/theme';
import {SUPPORTED_LANGUAGES} from '~/i18n';
import {Button} from '~/ui/button';

export const REPOSITORY_URL = 'https://github.com/cvprun/cvp-labeling-2d';

const SELECT_CLASS =
  'h-8 rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none';

export interface TopBarProps {
  samples: readonly Sample[];
  openSampleId: string | null;
  onOpenSample: (sampleId: string) => void;
  /** 샘플 목록으로 간다(고르기의 첫 항목). */
  onCloseSample: () => void;
  onAddFiles: () => void;
  onExportSample: () => void;
  onExportAll: () => void;
  onClearAll: () => void;
}

/**
 * 위 띠: 앱 이름 · 샘플 고르기(첫 항목은 샘플 목록) · 파일 추가 · 내보내기 · 모두 지우기 · 언어 · 테마 · 저장소.
 * 클래스는 편집기의 클래스 탭이 다룬다.
 */
export default function TopBar({
  samples,
  openSampleId,
  onOpenSample,
  onCloseSample,
  onAddFiles,
  onExportSample,
  onExportAll,
  onClearAll,
}: TopBarProps) {
  const {t, i18n} = useTranslation();
  const theme = useTheme();
  const hasSamples = samples.length > 0;

  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <h1 className="mr-2 text-sm font-semibold">{t('app.title')}</h1>
      {hasSamples && (
        <select
          aria-label={t('topbar.sample')}
          className={`${SELECT_CLASS} max-w-64`}
          value={openSampleId ?? ''}
          onChange={e =>
            e.target.value ? onOpenSample(e.target.value) : onCloseSample()
          }
        >
          <option value="">{t('topbar.allSamples', {count: samples.length})}</option>
          {samples.map(s => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      <Button variant="outline" size="sm" onClick={onAddFiles}>
        <FilePlus />
        {t('topbar.addFiles')}
      </Button>
      {hasSamples && (
        <>
          {openSampleId && (
            <Button variant="outline" size="sm" onClick={onExportSample}>
              <Download />
              {t('topbar.exportSample')}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onExportAll}>
            <Download />
            {t('topbar.exportAll')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClearAll}>
            <Trash2 />
            {t('topbar.clearAll')}
          </Button>
        </>
      )}
      <div className="ml-auto flex items-center gap-2">
        <select
          aria-label={t('topbar.language')}
          className={SELECT_CLASS}
          value={i18n.resolvedLanguage ?? 'en'}
          onChange={e => void i18n.changeLanguage(e.target.value)}
        >
          {SUPPORTED_LANGUAGES.map(lng => (
            <option key={lng} value={lng}>
              {lng === 'ko' ? '한국어' : 'English'}
            </option>
          ))}
        </select>
        <select
          aria-label={t('topbar.theme')}
          className={SELECT_CLASS}
          value={theme}
          onChange={e => setTheme(e.target.value as Theme)}
        >
          {THEMES.map(value => (
            <option key={value} value={value}>
              {t(`theme.${value}`)}
            </option>
          ))}
        </select>
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('app.repository')}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ExternalLink className="size-4" />
        </a>
      </div>
    </header>
  );
}
