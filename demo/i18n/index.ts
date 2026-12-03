import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import {initReactI18next} from 'react-i18next';

import en from '~/i18n/locales/en.json';
import ko from '~/i18n/locales/ko.json';

/**
 * 데모 앱의 문구 네임스페이스. 편집기의 문구는 편집기 묶음(`editor2dI18n`)이 따로 가지고, 편집기 화면
 * (`~/EditorScreen`)이 읽힐 때 등록한다. 여기서 라이브러리를 가져오면 첫 화면이 편집기(Konva)까지 받는다.
 */
export const DEMO_NS = 'demo';

export const SUPPORTED_LANGUAGES = ['ko', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

i18n.on('languageChanged', language => {
  document.documentElement.lang = i18n.resolvedLanguage ?? language;
});

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      ko: {[DEMO_NS]: ko},
      en: {[DEMO_NS]: en},
    },
    ns: [DEMO_NS],
    defaultNS: DEMO_NS,
    fallbackLng: 'en',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    // 브라우저의 `ko-KR` · `en-US` 를 `ko` · `en` 으로 읽는다.
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    interpolation: {escapeValue: false},
    // 문구가 번들 안에 있다. 첫 화면부터 번역되도록 동기로 초기화한다.
    initAsync: false,
    react: {useSuspense: false},
    detection: {order: ['localStorage', 'navigator'], caches: ['localStorage']},
  });

export {i18n};

/** 편집기 묶음의 문구를 등록한다. 여러 번 불러도 같다. */
export function registerEditorStrings(bundle: {
  ns: string;
  resources: Readonly<Record<Language, object>>;
}) {
  for (const language of SUPPORTED_LANGUAGES) {
    if (!i18n.hasResourceBundle(language, bundle.ns)) {
      i18n.addResourceBundle(language, bundle.ns, bundle.resources[language]);
    }
  }
}
