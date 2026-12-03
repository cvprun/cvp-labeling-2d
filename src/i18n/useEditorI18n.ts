import {useTranslation} from 'react-i18next';

/** 2D 편집기의 i18next 네임스페이스. host 가 `editor2dI18n` 으로 등록한다. */
export const I18N_NS = 'editor2d';

/**
 * 2D 편집기의 문구. 키는 `annotate.…` 등 앱에서 쓰던 그대로이고 문구는 이 편집기의 `locales/*.json` 에
 * 있다. `i18n` 은 날짜 형식에 지금 언어를 읽는 곳이 쓴다.
 */
export function useEditorI18n() {
  const {t, i18n} = useTranslation(I18N_NS);
  return {t, i18n};
}
