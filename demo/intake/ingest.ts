/**
 * 놓인 파일을 스토어에 넣는다. 이미지 · 동영상을 모두 샘플로 더한 뒤에 `.json`(CVP)을 적용한다. 그래야 놓인
 * 순서와 무관하게 CVP 의 라벨이 같은 이름의 샘플을 찾는다.
 */
import {looksLikeCvp, parseCvpText} from '~/cvp/parse';
import {addMedia, applyCvp, type ApplyCvpResult, type MediaItem} from '~/host/actions';
import type {DemoState, Store} from '~/host/store';
import {
  mediaKindOf,
  readMediaInfo,
  type MediaInfo,
  type MediaKind,
} from '~/intake/media';

export type IntakeSkipReason = 'unsupported' | 'readFailed' | 'notCvp';

export interface IntakeSkip {
  file: string;
  reason: IntakeSkipReason;
}

export interface IngestSummary {
  added: number;
  duplicates: string[];
  skipped: IntakeSkip[];
  /** CVP 파일을 하나라도 적용했으면 그 합계. */
  cvp: ApplyCvpResult | null;
}

export function isCvpFile(name: string): boolean {
  return /\.json$/i.test(name);
}

async function readCvp(file: File) {
  const text = await file.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  return looksLikeCvp(json) ? parseCvpText(text) : null;
}

export type ReadMediaInfo = (file: File, kind: MediaKind) => Promise<MediaInfo>;

export async function ingestFiles(
  store: Store<DemoState>,
  files: readonly File[],
  readInfo: ReadMediaInfo = readMediaInfo
): Promise<IngestSummary> {
  const skipped: IntakeSkip[] = [];
  const media: Array<{file: File; kind: MediaKind}> = [];
  const cvpFiles: File[] = [];
  for (const file of files) {
    const kind = mediaKindOf(file);
    if (kind) media.push({file, kind});
    else if (isCvpFile(file.name)) cvpFiles.push(file);
    else skipped.push({file: file.name, reason: 'unsupported'});
  }

  const read = await Promise.all(
    media.map(async ({file, kind}): Promise<MediaItem | null> => {
      try {
        return {file, kind, info: await readInfo(file, kind)};
      } catch {
        skipped.push({file: file.name, reason: 'readFailed'});
        return null;
      }
    })
  );
  const {added, duplicates} = addMedia(
    store,
    read.filter((item): item is MediaItem => item !== null)
  );

  let cvp: ApplyCvpResult | null = null;
  for (const file of cvpFiles) {
    const parsed = await readCvp(file);
    if (!parsed) {
      skipped.push({file: file.name, reason: 'notCvp'});
      continue;
    }
    const applied = applyCvp(store, parsed);
    cvp = cvp
      ? {
          samples: cvp.samples + applied.samples,
          annotations: cvp.annotations + applied.annotations,
          classes: cvp.classes + applied.classes,
          unmatched: cvp.unmatched + applied.unmatched,
          invalid: cvp.invalid + applied.invalid,
        }
      : applied;
  }
  return {added, duplicates, skipped, cvp};
}
