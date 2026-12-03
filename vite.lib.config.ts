import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

import {isExternal, packageAliases, packageInfo} from './scripts/package-info.mjs';

const ROOT = import.meta.dirname;
const {entries, externals} = packageInfo(ROOT);

/**
 * npm 라이브러리(src/)의 JS 빌드. 결과는 dist-lib/ 이고 scripts/build-lib.mjs 가 CSS · 타입 선언을 더한다.
 * dependencies · peerDependencies 는 묶지 않는다(소비자의 번들러가 하나로 모은다).
 */
export default defineConfig({
  plugins: [react()],
  resolve: {alias: packageAliases(ROOT)},
  worker: {format: 'es'},
  build: {
    outDir: 'dist-lib',
    emptyOutDir: false,
    copyPublicDir: false,
    sourcemap: true,
    minify: false,
    target: 'es2022',
    lib: {entry: entries, formats: ['es']},
    rolldownOptions: {
      external: id => isExternal(id, externals),
      output: {chunkFileNames: 'chunks/[name]-[hash].js'},
    },
  },
});
