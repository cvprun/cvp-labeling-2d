/**
 * 데모 앱의 메모리 스토어(docs/guides/demo-app.md). 서버 · 저장소가 없다. 새로 고치면 사라진다. 상태는
 * 바꿀 때마다 새 객체로 갈아 끼운다(`useSyncExternalStore` 가 참조로 바뀜을 안다).
 */
import type {AnnotationRow, ClassRow, Sample} from '@cvprun/labeling-2d';

export interface Store<S> {
  getState(): S;
  setState(update: (state: S) => S): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(update) {
      const next = update(state);
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 데모의 데이터셋 id. 데이터셋은 하나뿐이다. */
export const DATASET_ID = 'local';

export interface DemoState {
  /** 놓은 순서. 이전 · 다음 샘플 이동이 이 순서를 따른다. */
  samples: Sample[];
  /** 샘플 id → 놓은 원본. 편집기가 `getSampleContent` 로 받는다. */
  files: Record<string, File>;
  /** 샘플 id → 이미지 원본의 `blob:` 주소(샘플 목록 · 위치 팝오버의 썸네일). 동영상은 없다. */
  thumbnails: Record<string, string>;
  classes: ClassRow[];
  /** 샘플 id → 어노테이션 행. */
  annotations: Record<string, AnnotationRow[]>;
  /** 편집기로 연 샘플. 없으면 샘플 목록을 보인다. */
  openSampleId: string | null;
  /** 마지막 내보내기 뒤에 저장한 것이 있는가. 참이면 떠날 때 묻는다. */
  dirtySinceExport: boolean;
  /**
   * 바깥(CVP 파일)에서 어노테이션을 넣을 때마다 오른다. 편집기는 샘플을 열 때 한 번만 어노테이션을 읽으므로
   * 앱이 이 값을 편집기의 `key` 에 넣어 다시 그린다.
   */
  loadRevision: number;
}

export const EMPTY_STATE: DemoState = {
  samples: [],
  files: {},
  thumbnails: {},
  classes: [],
  annotations: {},
  openSampleId: null,
  dirtySinceExport: false,
  loadRevision: 0,
};

/** 앱이 쓰는 하나뿐인 스토어. 시험은 `createStore` 로 따로 만든다. */
export const demoStore = createStore<DemoState>(EMPTY_STATE);
