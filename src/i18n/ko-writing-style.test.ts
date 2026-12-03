import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

/**
 * 한국어 화면 문구의 표기 통일 가드. labeling.cvp.run 의 같은 이름 테스트를 옮겼다. 편집기(`src/`)와
 * 데모 앱(`demo/`)의 `ko.json` 을 읽는다.
 *
 * 같은 뜻을 여러 표기로 적으면 화면마다 말이 달라진다. 여기서 막는 것은 2026-10-19 전수
 * 정리에서 고른 표기 — 말줄임표는 `…` 하나, 실패 문구는 `~하지 못했습니다`, 다시 시도는
 * `다시 시도하세요`, 용어는 학습·편집기·디렉터리·라벨·장치·플랜·애플리케이션·동영상 — 와
 * 문체 규칙(해요체·`~할까요?`·개발 은어 금지)이다.
 */
const BANNED: readonly {pattern: RegExp; why: string}[] = [
  {pattern: /\.\.\./, why: '말줄임표는 … 하나로 적는다'},
  {pattern: /어플리케이션/, why: '애플리케이션'},
  {pattern: /에디터/, why: '편집기'},
  {pattern: /디렉토리/, why: '디렉터리'},
  {pattern: /레이블/, why: '라벨'},
  {pattern: /디바이스/, why: '장치'},
  {pattern: /요금제/, why: '플랜'},
  {pattern: /훈련/, why: '학습'},
  {pattern: /로딩 중/, why: '불러오는 중…'},
  {pattern: /로테이션|토큰 회전|토큰을 회전/, why: '토큰 교체'},
  {pattern: /변경사항/, why: '변경 사항'},
  {pattern: /더보기/, why: '더 보기'},
  {pattern: /저장되었습니다/, why: '저장했습니다'},
  {pattern: /에 실패했습니다/, why: '~하지 못했습니다'},
  {pattern: /다시 시도해 주세요/, why: '다시 시도하세요'},
  {pattern: /해 ?보세요/, why: '~하세요 (권유형 ~해 보세요 금지)'},
  {pattern: /(까요|나요)\?/, why: '~하시겠습니까? · ~합니까?'},
  {pattern: /(?<![세셔개필중소수주])요[.?!]?$/, why: '해요체 금지'},
  {
    pattern: /(?<![가-힣])도는 |돌고 있|띄우지|새 런을 띄/,
    why: '개발 은어(돌다·띄우다)는 실행하다·시작하다로',
  },
  {
    pattern: /헛 (탐지|경보|예측)|헷갈리|모자라|따지지 않/,
    why: '구어 어휘(오탐 · 혼동 · 부족 · 고려)',
  },
  {pattern: /돼 (있|야)/, why: '축약하지 않는다 — 되어'},
];

/** 문장 끝 종결어미 — 마침표 또는 물음표가 따라와야 한다. */
const SENTENCE_END = /(습니다|합니다|세요|됩니다|입니다|십니까|습니까|합니까)$/;

/** 제목 · 라벨 · 플레이스홀더는 문장이 아니므로 마침표를 세지 않는다. */
const NOT_A_SENTENCE_KEY =
  /(placeholder|Placeholder|title|Title|label|Label|heading|Heading|tab|Tab|badge|Badge)$/;

/** 라틴 문자 · 숫자 · 보간 뒤의 조사는 띄어 쓴다 (`SDK 로`, `{{name}} 이`). */
const PARTICLE_GLUED =
  /[A-Za-z0-9}](?:으로|에서|에게|부터|까지|이며|이면|라면|이라|인지|로|를|을|은|는|이|가|의|에|와|과|도|만)(?=[\s.,·?!]|$)/;
/** 수사(20만 · 300만)는 조사가 아니다. */
const NUMERAL_UNIT = /\d(?:만|억|천)(?=[\s.,·?!]|$)/;

/** 키 단위 예외 — 이유를 함께 적는다. */
const ALLOWED: readonly {key: RegExp; pattern: RegExp; why: string}[] = [
  {key: /^sampleUpload\.reportElapsed$/, pattern: /요$/, why: '소요(所要)'},
  {key: /^annotate\.dimension\.gapHint$/, pattern: /띄/, why: '간격을 띄우다(표준어)'},
];

function leaves(node: unknown, prefix: string, out: [string, string][]) {
  if (typeof node === 'string') {
    out.push([prefix, node]);
    return;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      leaves(value, prefix ? `${prefix}.${key}` : key, out);
    }
  }
}

function allowed(key: string, pattern: RegExp): boolean {
  return ALLOWED.some(
    rule => rule.key.test(key) && rule.pattern.source === pattern.source
  );
}

/** 편집기와 데모 앱의 `ko.json`. */
function koLocaleFiles(): {file: string; path: string}[] {
  const repo = join(__dirname, '..', '..');
  return ['src/i18n/locales/ko.json', 'demo/i18n/locales/ko.json'].map(file => ({
    file,
    path: join(repo, file),
  }));
}

describe('ko locale writing style', () => {
  for (const {file, path} of koLocaleFiles()) {
    const tree = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    const entries: [string, string][] = [];
    leaves(tree, '', entries);

    it(`${file} uses the agreed spellings and register`, () => {
      const offending: string[] = [];
      for (const [key, value] of entries) {
        for (const {pattern, why} of BANNED) {
          if (
            pattern.test(value) &&
            !allowed(key, pattern) &&
            !allowedLoose(key, value, pattern)
          ) {
            offending.push(`${key}: ${value}  ← ${why}`);
          }
        }
      }
      expect(offending).toEqual([]);
    });

    it(`${file} ends sentences with a period`, () => {
      const offending = entries
        .filter(([key]) => !NOT_A_SENTENCE_KEY.test(key))
        .filter(([, value]) => SENTENCE_END.test(value))
        .map(([key, value]) => `${key}: ${value}`);
      expect(offending).toEqual([]);
    });

    it(`${file} spaces particles after Latin text`, () => {
      const offending = entries
        .filter(([, value]) => {
          const m = PARTICLE_GLUED.exec(value);
          return m !== null && !NUMERAL_UNIT.test(m[0]);
        })
        .map(([key, value]) => `${key}: ${value}`);
      expect(offending).toEqual([]);
    });
  }
});

/** 패턴 단위로 넓게 허용하는 예외. `띄` 는 간격 뜻일 때만 허용한다. ALLOWED 가 못 거르는 조합을 거른다. */
function allowedLoose(key: string, value: string, pattern: RegExp): boolean {
  if (pattern.source.includes('띄우지') && /띄우는 간격|시각을 띄워/.test(value))
    return true;
  return ALLOWED.some(rule => rule.key.test(key) && rule.pattern.test(value));
}
