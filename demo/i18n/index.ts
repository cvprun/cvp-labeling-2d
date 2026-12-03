import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import {initReactI18next} from 'react-i18next';

import {editor2dI18n} from '@cvprun/labeling-2d';

import en from '~/i18n/locales/en.json';
import ko from '~/i18n/locales/ko.json';

/** 데모 앱의 문구 네임스페이스. 편집기의 문구는 편집기 묶음(`editor2dI18n`)이 따로 가진다. */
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
      ko: {[DEMO_NS]: ko, [editor2dI18n.ns]: editor2dI18n.resources.ko},
      en: {[DEMO_NS]: en, [editor2dI18n.ns]: editor2dI18n.resources.en},
    },
    ns: [DEMO_NS, editor2dI18n.ns],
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
