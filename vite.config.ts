import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

import {packageAliases, packageInfo} from './scripts/package-info.mjs';

const ROOT = import.meta.dirname;
const {devPort} = packageInfo(ROOT);

/**
 * 데모 앱(demo/)의 빌드. 결과는 dist/ 이고 Cloudflare Pages 의 `React (Vite)` 프리셋이 그대로 올린다
 * (빌드 명령 `npm run build`, 출력 `dist`). 라이브러리 빌드는 vite.lib.config.ts 가 맡는다.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {alias: packageAliases(ROOT)},
  server: {port: devPort, strictPort: true},
  worker: {format: 'es'},
  build: {
    outDir: 'dist',
    sourcemap: true,
    rolldownOptions: {
      output: {
        // 편집기 화면(EditorScreen)은 처음 샘플을 열 때 읽는다. 그 덩어리에서 캔버스(Konva)와 끌어 옮기기
        // (dnd-kit)를 떼어 내 한 덩어리가 Vite 의 500 kB 경고를 넘지 않게 한다. 둘 다 편집기만 쓰므로 여전히
        // 편집기를 열 때 받는다.
        codeSplitting: {
          groups: [
            // 앞의 그룹이 먼저 가져간다. React 를 먼저 떼어 두지 않으면 Konva 그룹이 의존성인 React 까지
            // 끌어가고 첫 화면이 Konva 덩어리를 받는다.
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: 'konva',
              test: /node_modules[\\/](konva|react-konva|react-reconciler|its-fine)[\\/]/,
            },
            {name: 'dnd-kit', test: /node_modules[\\/]@dnd-kit[\\/]/},
          ],
        },
      },
    },
  },
});
