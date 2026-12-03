import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

import {packageAliases, packageInfo} from './scripts/package-info.mjs';

const ROOT = import.meta.dirname;
const {devPort, demoChunkGroups, demoChunkSizeWarningLimit} = packageInfo(ROOT);

/**
 * 데모 앱(demo/)의 빌드. 결과는 dist/ 이고 Cloudflare Pages 의 `React (Vite)` 프리셋이 그대로 올린다
 * (빌드 명령 `npm run build`, 출력 `dist`). 라이브러리 빌드는 vite.lib.config.ts 가 맡는다.
 *
 * 덩어리 나누기와 한도는 저장소마다 다르므로 package.json 의 `config.demoChunks` ·
 * `config.demoChunkSizeWarningLimit` 에서 읽는다(scripts/package-info.mjs, docs/guides/demo-app.md 의 "덩어리").
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {alias: packageAliases(ROOT)},
  server: {port: devPort, strictPort: true},
  worker: {format: 'es'},
  build: {
    outDir: 'dist',
    sourcemap: true,
    chunkSizeWarningLimit: demoChunkSizeWarningLimit,
    rolldownOptions:
      demoChunkGroups.length > 0
        ? {output: {codeSplitting: {groups: demoChunkGroups}}}
        : {},
  },
});
