/**
 * 빈 화면에서 바로 고르는 데모 샘플. 파일은 `public/samples/` 에 있고(출처와 라이선스는
 * `public/samples/LICENSES.md`), 고르면 받아서 놓은 파일과 같은 길(`ingestFiles`)로 넣는다. 저장소마다 다른 목록은
 * `~/intake/samples` 에 둔다.
 */
export interface DemoSampleSet {
  /** 설명 문구의 키(`demoSamples.sets.<id>`). */
  id: string;
  /** 보이는 이름. 데이터셋의 고유 이름이라 번역하지 않는다. */
  name: string;
  /**
   * `public/samples/` 아래의 경로. 파일 이름이 샘플 이름이 된다. `.json` 은 라벨(CVP 매니페스트, 원본 데이터셋의
   * 라벨을 `scripts/official-cvp.mjs` 로 바꾼 것)이고 놓은 CVP 처럼 같은 이름의 샘플에 붙는다.
   */
  files: readonly string[];
  /** 라벨 파일의 어노테이션 수(카드에 보인다). 라벨이 없으면 뺀다. 시험이 실제 파일과 맞춘다. */
  labels?: number;
  /** 파일 크기의 합(카드에 보인다). 시험이 실제 파일과 맞춘다. */
  bytes: number;
  /** 카드의 미리보기 그림(`public/samples/` 아래). */
  thumb: string;
  /** 원본의 라이선스 이름과 출처 주소. */
  license: string;
  source: string;
}

/** 샘플이 되는 파일(라벨 파일을 뺀 것). */
export function sampleFiles(set: DemoSampleSet): readonly string[] {
  return set.files.filter(path => !isLabelFile(path));
}

export function isLabelFile(path: string): boolean {
  return /\.json$/i.test(path);
}

export function sampleUrl(path: string): string {
  return `${import.meta.env.BASE_URL}samples/${path}`;
}

/** 묶음의 파일을 모두 받아 `File` 로 돌려준다. 하나라도 받지 못하면 던진다. */
export function fetchSampleSet(set: DemoSampleSet): Promise<File[]> {
  return Promise.all(
    set.files.map(async path => {
      const response = await fetch(sampleUrl(path));
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      const blob = await response.blob();
      return new File([blob], path.slice(path.lastIndexOf('/') + 1), {type: blob.type});
    })
  );
}
