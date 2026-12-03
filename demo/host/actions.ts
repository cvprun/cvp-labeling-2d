/**
 * 스토어를 바꾸는 동작. 모두 `(store, …) => 결과` 꼴의 함수라 시험이 스토어를 따로 만들어 부른다.
 */
import type {
  AnnotationRow,
  ClassInput,
  ClassRow,
  ReplaceAnnotationsItem,
  Sample,
} from '@cvprun/labeling-2d';

import type {ParsedCvp} from '~/cvp/parse';
import {DATASET_ID, EMPTY_STATE, type DemoState, type Store} from '~/host/store';
import {mediaMimeOf, type MediaInfo, type MediaKind} from '~/intake/media';

type DemoStore = Store<DemoState>;

/** 데모의 사용자 id. 행의 `created_by` 에 쓴다. */
export const LOCAL_USER_ID = 'local';

function newId(): string {
  return crypto.randomUUID();
}

/** 지금 시각(ISO). `updated_at` 이 늘 앞으로 가도록 같은 밀리초면 1 ms 를 더한다. */
let lastStamp = 0;
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}

export interface MediaItem {
  file: File;
  kind: MediaKind;
  info: MediaInfo;
}

export interface AddMediaResult {
  added: number;
  /** 같은 이름의 샘플이 이미 있어 건너뛴 파일. */
  duplicates: string[];
}

/** 썸네일 주소. 테스트 환경(jsdom)처럼 `createObjectURL` 이 없으면 만들지 않는다. */
function thumbnailUrl(file: File): string | null {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
}

/**
 * 읽은 이미지 · 동영상을 샘플로 더한다. 같은 이름은 건너뛴다. 샘플 행은 labeling 의 업로드가 만드는 행과 같은
 * 칸을 채운다(`frame_count` 는 비우고 `metadata` 는 빈 객체).
 */
export function addMedia(
  store: DemoStore,
  items: readonly MediaItem[]
): AddMediaResult {
  const result: AddMediaResult = {added: 0, duplicates: []};
  store.setState(state => {
    const names = new Set(state.samples.map(s => s.name.toLowerCase()));
    const samples = [...state.samples];
    const files = {...state.files};
    const thumbnails = {...state.thumbnails};
    for (const {file, kind, info} of items) {
      const key = file.name.toLowerCase();
      if (names.has(key)) {
        result.duplicates.push(file.name);
        continue;
      }
      names.add(key);
      const id = newId();
      const now = stamp();
      samples.push({
        id,
        dataset_id: DATASET_ID,
        name: file.name,
        sample_type: kind,
        storage_key: file.name,
        mime_type: mediaMimeOf(file),
        file_size: file.size,
        width: info.width,
        height: info.height,
        duration: info.duration,
        frame_count: null,
        metadata: {},
        status: 'unlabeled',
        created_by: LOCAL_USER_ID,
        created_at: now,
        updated_at: now,
      });
      files[id] = file;
      if (kind === 'image') {
        const url = thumbnailUrl(file);
        if (url) thumbnails[id] = url;
      }
      result.added++;
    }
    if (result.added === 0) return state;
    return {...state, samples, files, thumbnails};
  });
  return result;
}

export function openSample(store: DemoStore, sampleId: string) {
  store.setState(state =>
    state.openSampleId === sampleId || !state.samples.some(s => s.id === sampleId)
      ? state
      : {...state, openSampleId: sampleId}
  );
}

/** 편집기를 닫고 샘플 목록으로 간다. */
export function closeSample(store: DemoStore) {
  store.setState(state =>
    state.openSampleId === null ? state : {...state, openSampleId: null}
  );
}

function rowFromItem(
  sampleId: string,
  item: ReplaceAnnotationsItem,
  index: number,
  now: string
): AnnotationRow {
  return {
    id: newId(),
    sample_id: sampleId,
    class_id: item.classId,
    geometry_type: item.geometryType,
    geometry: item.geometry,
    frame_index: item.frameIndex ?? null,
    track_id: item.trackId ?? null,
    is_locked: item.isLocked ?? false,
    is_hidden: item.isHidden ?? false,
    sort_order: index,
    created_by: LOCAL_USER_ID,
    created_at: now,
    updated_at: now,
  };
}

/** 샘플의 어노테이션을 통째로 바꾸고 `updated_at` 을 올린다(편집기의 저장). */
export function replaceAnnotations(
  store: DemoStore,
  sampleId: string,
  items: readonly ReplaceAnnotationsItem[]
): AnnotationRow[] {
  if (!store.getState().samples.some(s => s.id === sampleId)) {
    throw new Error(`없는 샘플: ${sampleId}`);
  }
  const now = stamp();
  const rows = items.map((item, i) => rowFromItem(sampleId, item, i, now));
  store.setState(state => ({
    ...state,
    annotations: {...state.annotations, [sampleId]: rows},
    samples: state.samples.map(s => (s.id === sampleId ? {...s, updated_at: now} : s)),
    dirtySinceExport: true,
  }));
  return rows;
}

/** 클래스의 기본 색. CVP 에 색이 없을 때 차례로 쓴다. */
export const CLASS_COLORS = [
  '#e5484d',
  '#3e63dd',
  '#30a46c',
  '#f76b15',
  '#8e4ec6',
  '#12a594',
  '#d6409f',
  '#ffc53d',
] as const;

export type ClassError = 'emptyName' | 'duplicateName';

function nameTaken(classes: readonly ClassRow[], name: string, except?: string) {
  const key = name.trim().toLowerCase();
  return classes.some(c => c.id !== except && c.name.trim().toLowerCase() === key);
}

/** 다음 단축키(1 … 9). 다 쓰면 없다. */
function nextHotkey(classes: readonly ClassRow[]): string | null {
  for (let n = 1; n <= 9; n++) {
    if (!classes.some(c => c.hotkey === String(n))) return String(n);
  }
  return null;
}

/** 편집기의 클래스 만들기. 이름이 비었거나 겹치면 갈래를 돌려준다. */
export function createClass(
  store: DemoStore,
  input: ClassInput & {name: string}
): ClassRow | ClassError {
  const name = input.name.trim();
  if (!name) return 'emptyName';
  const state = store.getState();
  if (nameTaken(state.classes, name)) return 'duplicateName';
  const now = stamp();
  const cls: ClassRow = {
    id: newId(),
    dataset_id: DATASET_ID,
    name,
    color: input.color ?? CLASS_COLORS[state.classes.length % CLASS_COLORS.length],
    geometry_type: input.geometryType ?? 'any',
    hotkey: input.hotkey ?? null,
    settings: input.settings ?? {},
    sort_order:
      input.sortOrder ??
      state.classes.reduce((max, c) => Math.max(max, c.sort_order + 1), 0),
    created_at: now,
    updated_at: now,
  };
  store.setState(s => ({...s, classes: [...s.classes, cls], dirtySinceExport: true}));
  return cls;
}

/** 편집기의 클래스 고치기. 준 칸만 바꾼다. */
export function updateClass(
  store: DemoStore,
  classId: string,
  input: ClassInput
): ClassError | null {
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) return 'emptyName';
    if (nameTaken(store.getState().classes, name, classId)) return 'duplicateName';
  }
  const now = stamp();
  store.setState(s => ({
    ...s,
    classes: s.classes.map(c =>
      c.id === classId
        ? {
            ...c,
            ...(input.name !== undefined ? {name: input.name.trim()} : {}),
            ...(input.color !== undefined ? {color: input.color} : {}),
            ...(input.geometryType !== undefined
              ? {geometry_type: input.geometryType}
              : {}),
            ...(input.hotkey !== undefined ? {hotkey: input.hotkey} : {}),
            ...(input.settings !== undefined ? {settings: input.settings} : {}),
            ...(input.sortOrder !== undefined ? {sort_order: input.sortOrder} : {}),
            updated_at: now,
          }
        : c
    ),
    dirtySinceExport: true,
  }));
  return null;
}

/** 클래스를 쓰는 어노테이션 수를 지오메트리별로 센다. */
export function classGeometryUsage(
  annotations: DemoState['annotations'],
  classId: string
): Partial<Record<string, number>> {
  const usage: Partial<Record<string, number>> = {};
  for (const rows of Object.values(annotations)) {
    for (const row of rows) {
      if (row.class_id === classId) {
        usage[row.geometry_type] = (usage[row.geometry_type] ?? 0) + 1;
      }
    }
  }
  return usage;
}

export function markExported(store: DemoStore) {
  store.setState(s => (s.dirtySinceExport ? {...s, dirtySinceExport: false} : s));
}

/** 모두 지운다. 썸네일 주소를 돌려준다. */
export function clearAll(store: DemoStore) {
  store.setState(state => {
    if (typeof URL.revokeObjectURL === 'function') {
      for (const url of Object.values(state.thumbnails)) URL.revokeObjectURL(url);
    }
    return {...EMPTY_STATE, loadRevision: state.loadRevision + 1};
  });
}

export interface ApplyCvpResult {
  /** 어노테이션을 넣은 샘플 수. */
  samples: number;
  /** 넣은 어노테이션 수. */
  annotations: number;
  /** 새로 만든 클래스 수. */
  classes: number;
  /** 같은 이름의 샘플이 없어 넣지 못한 어노테이션 수. */
  unmatched: number;
  /** 읽지 못한 줄 수. */
  invalid: number;
}

/**
 * CVP 파일의 어노테이션을 이름이 같은 샘플에 넣는다(그 샘플의 어노테이션을 바꾼다). 클래스는 이름으로 맞추고
 * 없으면 힌트(색 · 도형 · 설정 · 단축키)로 만든다. 힌트에 도형이 없으면 첫 어노테이션의 도형을 쓴다.
 */
export function applyCvp(store: DemoStore, parsed: ParsedCvp): ApplyCvpResult {
  const result: ApplyCvpResult = {
    samples: 0,
    annotations: 0,
    classes: 0,
    unmatched: 0,
    invalid: parsed.diagnostics.filter(d => d.code === 'badItem').length,
  };
  store.setState(state => {
    const classes = [...state.classes];
    const classByName = new Map(classes.map(c => [c.name.trim().toLowerCase(), c]));
    const sampleByName = new Map(state.samples.map(s => [s.name.toLowerCase(), s]));
    const annotations = {...state.annotations};
    const touched = new Set<string>();
    const now = stamp();

    const classFor = (name: string, geometryType: string): ClassRow => {
      const key = name.trim().toLowerCase();
      const found = classByName.get(key);
      if (found) return found;
      const hint = parsed.classHints[name] ?? {};
      const hotkey =
        hint.hotkey === null
          ? null
          : hint.hotkey && !classes.some(c => c.hotkey === hint.hotkey)
            ? hint.hotkey
            : nextHotkey(classes);
      const cls: ClassRow = {
        id: newId(),
        dataset_id: DATASET_ID,
        name: name.trim(),
        color: hint.color ?? CLASS_COLORS[classes.length % CLASS_COLORS.length],
        geometry_type: hint.geometry_type ?? geometryType,
        hotkey,
        settings: hint.settings ?? {},
        sort_order: classes.length,
        created_at: now,
        updated_at: now,
      };
      classes.push(cls);
      classByName.set(key, cls);
      result.classes++;
      return cls;
    };

    for (const entry of parsed.samples) {
      const sample: Sample | undefined = sampleByName.get(entry.name.toLowerCase());
      if (!sample) {
        result.unmatched += entry.items.length;
        continue;
      }
      annotations[sample.id] = entry.items.map((item, i) => ({
        id: newId(),
        sample_id: sample.id,
        class_id: classFor(item.class_name, item.geometry_type).id,
        geometry_type: item.geometry_type,
        geometry: item.geometry,
        frame_index: item.frame_index,
        track_id: item.track_id,
        is_locked: item.is_locked,
        is_hidden: item.is_hidden,
        sort_order: i,
        created_by: LOCAL_USER_ID,
        created_at: now,
        updated_at: now,
      }));
      touched.add(sample.id);
      result.annotations += entry.items.length;
    }
    result.samples = touched.size;
    if (touched.size === 0 && result.classes === 0) return state;
    return {
      ...state,
      classes,
      annotations,
      samples: state.samples.map(s =>
        touched.has(s.id) ? {...s, updated_at: now} : s
      ),
      loadRevision: state.loadRevision + 1,
    };
  });
  return result;
}
