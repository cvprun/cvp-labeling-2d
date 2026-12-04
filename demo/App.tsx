import {
  lazy,
  Suspense,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {useTranslation} from 'react-i18next';
import {toast, Toaster} from 'sonner';

import ClearDialog from '~/chrome/ClearDialog';
import {downloadJson} from '~/chrome/download';
import DropOverlay from '~/chrome/DropOverlay';
import EmptyState from '~/chrome/EmptyState';
import SampleGrid from '~/chrome/SampleGrid';
import {useIsDark} from '~/chrome/theme';
import TopBar from '~/chrome/TopBar';
import {useFileDrop} from '~/chrome/useFileDrop';
import {useLeaveGuard} from '~/chrome/useLeaveGuard';
import {buildCvp, cvpFileName} from '~/cvp/build';
import {clearAll, closeSample, markExported, openSample} from '~/host/actions';
import {demoStore} from '~/host/store';
import {fetchSampleSet, type DemoSampleSet} from '~/intake/demo-samples';
import type {IngestSummary} from '~/intake/ingest';

type T = ReturnType<typeof useTranslation>['t'];

// 편집기(Konva)와 파일 읽기는 처음 쓸 때 읽는다.
const EditorScreen = lazy(() => import('~/EditorScreen'));
const loadIngest = () => import('~/intake/ingest');

/** 파일 고르기 창이 보여 주는 형식. 놓기는 형식을 가리지 않고 받은 뒤 모르는 것을 알린다. */
const ACCEPT =
  'image/png,image/jpeg,image/webp,image/bmp,image/gif,.mp4,.webm,.mov,.json';

/** 받은 결과를 토스트로 알린다. */
function announce(summary: IngestSummary, t: T) {
  const {added, duplicates, skipped, cvp} = summary;
  if (added > 0) toast.success(t('intake.added', {count: added}));
  if (duplicates.length > 0)
    toast.warning(t('intake.duplicates', {count: duplicates.length}));
  if (cvp && cvp.annotations > 0)
    toast.success(t('intake.labels', {count: cvp.annotations}));
  if (cvp && cvp.unmatched > 0)
    toast.warning(t('intake.unmatched', {count: cvp.unmatched}));
  if (skipped.length > 0) {
    const files = skipped
      .map(s => `${s.file} (${t(`intake.reason.${s.reason}`)})`)
      .join(', ');
    toast.error(t('intake.skipped', {count: skipped.length, files}));
  }
  if (added === 0 && duplicates.length === 0 && skipped.length === 0 && !cvp) {
    toast.message(t('intake.nothing'));
  }
}

/** 데모 앱: 파일을 놓으면 브라우저 메모리에서 라벨링한다(docs/guides/demo-app.md). */
export default function App() {
  const {t} = useTranslation();
  const state = useSyncExternalStore(demoStore.subscribe, demoStore.getState);
  const dark = useIsDark();
  const [clearOpen, setClearOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const addFiles = () => fileInput.current?.click();

  useLeaveGuard(state.dirtySinceExport);

  const ingest = useCallback(
    (files: File[]) =>
      loadIngest()
        .then(({ingestFiles}) => ingestFiles(demoStore, files))
        .then(summary => {
          announce(summary, t);
          // 처음 놓은 파일이면 첫 샘플을 연다.
          const current = demoStore.getState();
          if (!current.openSampleId && summary.added === current.samples.length) {
            const first = current.samples[0];
            if (first) openSample(demoStore, first.id);
          }
        }),
    [t]
  );
  const onFiles = useCallback((files: File[]) => void ingest(files), [ingest]);
  const pickSample = (set: DemoSampleSet) =>
    fetchSampleSet(set)
      .then(ingest)
      .catch(() => {
        toast.error(t('demoSamples.failed', {name: set.name}));
      });
  const {dragging} = useFileDrop(onFiles);

  const exportCvp = (sampleId?: string) => {
    const current = demoStore.getState();
    const sample = current.samples.find(s => s.id === sampleId);
    const file = cvpFileName(sample?.name);
    downloadJson(file, buildCvp(current, {sampleId}));
    if (!sampleId) markExported(demoStore);
    toast.success(t('export.done', {file}));
  };

  const open = state.samples.find(s => s.id === state.openSampleId);

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <TopBar
        samples={state.samples}
        openSampleId={state.openSampleId}
        onOpenSample={id => openSample(demoStore, id)}
        onCloseSample={() => closeSample(demoStore)}
        onAddFiles={addFiles}
        onExportSample={() => exportCvp(state.openSampleId ?? undefined)}
        onExportAll={() => exportCvp()}
        onClearAll={() => setClearOpen(true)}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        {open ? (
          <Suspense fallback={null}>
            {/* 샘플을 옮겨도 편집기를 다시 만들지 않는다(labeling 처럼). CVP 를 읽으면 다시 만든다. */}
            <EditorScreen key={state.loadRevision} sampleId={open.id} />
          </Suspense>
        ) : state.samples.length > 0 ? (
          <SampleGrid
            samples={state.samples}
            thumbnails={state.thumbnails}
            annotations={state.annotations}
            onOpenSample={id => openSample(demoStore, id)}
          />
        ) : (
          <EmptyState onAddFiles={addFiles} onPickSample={pickSample} />
        )}
      </main>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        data-testid="file-input"
        accept={ACCEPT}
        onChange={e => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      {dragging && <DropOverlay />}
      <ClearDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        onConfirm={() => clearAll(demoStore)}
      />
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
