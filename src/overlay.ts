import type {OverlayOptions} from '@/lib/annotation-overlay';
import {useAnnotationEditor} from '@/store/annotation-editor';

/** 샘플 목록의 "오버레이 다시 만들기"가 쓰는 라벨 그림 만들기(docs/guides/editor-boundary.md). */
export {
  renderAnnotationOverlayBlob,
  type OverlayOptions,
} from '@/lib/annotation-overlay';

export type OverlayDisplay = Pick<
  OverlayOptions,
  'objectOpacity' | 'fillMode' | 'colorMode'
>;

/** 편집기에서 마지막으로 고른 표시 설정(불투명도 · 채우기 · 색). 오버레이를 편집기 화면과 같게 그린다. */
export function readOverlayDisplay(): OverlayDisplay {
  const {objectOpacity, fillMode, colorMode} = useAnnotationEditor.getState();
  return {objectOpacity, fillMode, colorMode};
}
