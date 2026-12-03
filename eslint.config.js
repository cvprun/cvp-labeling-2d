import js from '@eslint/js';
import {defineConfig, globalIgnores} from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import storybook from 'eslint-plugin-storybook';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// 라이브러리(src/)와 데모 앱(demo/)의 경계(docs/guides/demo-app.md). ESLint 가 보지 못하는 동적 import ·
// new URL · vi.mock 의 경로는 src/boundary.test.ts 가 본다.
const GUIDE = 'docs/guides/demo-app.md 를 본다.';

/**
 * labeling.cvp.run 에서 옮긴 편집기 화면. eslint-plugin-react-hooks 7.1 의 React Compiler 검증(렌더 중 ref
 * 읽기 · effect 안 setState · 수동 메모 보존)을 이 파일들만 끈다. 동작을 바꾸지 않고 옮겼기 때문이다.
 * 새 코드에는 넓히지 않는다.
 */
const COMPILER_EXCEPTIONS = ['src/Editor2D.tsx', 'src/components/CanvasViewport.tsx'];

export default defineConfig([
  globalIgnores([
    'dist',
    'dist-lib',
    'storybook-static',
    'node_modules',
    '.node',
    '.n',
    '.wrangler',
    '.pack-smoke',
    'playwright-report',
    'test-results',
  ]),
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {argsIgnorePattern: '^_', varsIgnorePattern: '^_'},
      ],
      '@typescript-eslint/no-empty-object-type': ['error', {allowInterfaces: 'always'}],
    },
  },
  {
    files: [
      '*.{ts,js,mjs}',
      'scripts/**/*.mjs',
      'e2e-tests/**/*.ts',
      '.storybook/main.ts',
    ],
    languageOptions: {globals: globals.node},
  },
  {
    files: ['src/**/*.{ts,tsx}', 'demo/**/*.{ts,tsx}', '.storybook/**/*.tsx'],
    languageOptions: {globals: globals.browser},
    plugins: {'react-hooks': reactHooks, 'react-refresh': reactRefresh},
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', {allowConstantExport: true}],
    },
  },
  ...(COMPILER_EXCEPTIONS.length > 0
    ? [
        {
          files: COMPILER_EXCEPTIONS,
          rules: {
            'react-hooks/refs': 'off',
            'react-hooks/set-state-in-effect': 'off',
            'react-hooks/immutability': 'off',
            'react-hooks/preserve-manual-memoization': 'off',
          },
        },
      ]
    : []),
  // 라이브러리: 자기 src/(@/…)와 npm 패키지만 가져온다.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^~/',
              message: `라이브러리는 데모 앱(~/…)을 가져오지 않는다. ${GUIDE}`,
            },
            {
              regex: '^@cvprun/labeling-',
              message: `라이브러리 안에서는 패키지 이름 대신 @/… 를 쓴다. ${GUIDE}`,
            },
            {
              regex: '^\\.\\.?/',
              message: `라이브러리 안에서는 상대 경로 대신 @/… 를 쓴다. ${GUIDE}`,
            },
          ],
        },
      ],
    },
  },
  // 데모 앱: 자기 demo/(~/…)와 라이브러리의 공개 진입점(패키지 이름) · npm 패키지만 가져온다.
  {
    files: ['demo/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@/',
              message: `데모 앱은 라이브러리를 패키지 이름(공개 진입점)으로만 가져온다. ${GUIDE}`,
            },
            {
              regex: '^\\.\\.?/',
              message: `데모 앱 안에서는 상대 경로 대신 ~/… 를 쓴다. ${GUIDE}`,
            },
          ],
        },
      ],
    },
  },
  // E2E 는 빌드한 데모 앱만 다룬다.
  {
    files: ['e2e-tests/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[@~]/',
              message: `E2E 는 src · demo 를 가져오지 않는다. ${GUIDE}`,
            },
          ],
        },
      ],
    },
  },
  ...storybook.configs['flat/recommended'],
  {
    files: ['**/*.stories.{ts,tsx}', '.storybook/**/*.tsx'],
    rules: {'react-refresh/only-export-components': 'off'},
  },
]);
