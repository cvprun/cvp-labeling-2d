/**
 * 데이터셋 입력값 길이 상한(코드포인트). postgres `510-datasets` 의 CHECK 와 같은
 * 값이어야 한다 — 어긋나면 힌트가 허용하는 길이를 DB 가 거절한다.
 */
export const CLASS_NAME_MAX = 128;
export const TAG_META_NAME_MAX = 128;

/** 라벨링 이슈 스레드의 코멘트 (620-issues). */
export const ISSUE_BODY_MAX = 4000;
