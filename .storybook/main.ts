import type {StorybookConfig} from '@storybook/react-vite';

/** 라이브러리 부품의 스토리. 빌드 설정은 저장소의 vite.config.ts(별칭 · Tailwind)를 그대로 쓴다. */
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: {name: '@storybook/react-vite', options: {}},
  core: {disableTelemetry: true},
  // 가장 큰 덩어리는 Storybook 자체의 미리보기 런타임이다. 라이브러리 번들과 무관하므로 경고 기준을 올린다.
  viteFinal: config => ({
    ...config,
    build: {...config.build, chunkSizeWarningLimit: 1500},
  }),
};

export default config;
