import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';

import type {Preview} from '@storybook/react-vite';

import {editor2dI18n} from '@cvprun/labeling-2d';

import '@cvprun/labeling-2d/style.css';

// 편집기의 문구 묶음을 등록한다(docs/guides/host-port.md "host 가 갖출 것").
void i18n.use(initReactI18next).init({
  resources: {
    ko: {[editor2dI18n.ns]: editor2dI18n.resources.ko},
    en: {[editor2dI18n.ns]: editor2dI18n.resources.en},
  },
  ns: [editor2dI18n.ns],
  defaultNS: editor2dI18n.ns,
  lng: 'ko',
  fallbackLng: 'en',
  supportedLngs: ['ko', 'en'],
  interpolation: {escapeValue: false},
  initAsync: false,
});

const preview: Preview = {
  globalTypes: {
    theme: {
      description: '테마',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          {value: 'light', title: 'Light', icon: 'sun'},
          {value: 'dark', title: 'Dark', icon: 'moon'},
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      description: '언어',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: [
          {value: 'ko', title: '한국어'},
          {value: 'en', title: 'English'},
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {theme: 'light', locale: 'ko'},
  parameters: {
    layout: 'padded',
    controls: {matchers: {color: /(background|color)$/i, date: /Date$/i}},
  },
  beforeEach: async ({globals}) => {
    // 편집기의 토큰은 `.dark` 아래에서 어두운 값으로 바뀐다(theme.css).
    document.documentElement.classList.toggle('dark', globals.theme === 'dark');
    await i18n.changeLanguage(globals.locale as string);
  },
};

export default preview;
