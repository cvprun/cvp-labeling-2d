import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

/**
 * package.json 에서 라이브러리 진입점 · 의존성 · 포트 · 데모 앱의 덩어리 나누기를 읽는다. 빌드 설정(vite · vitest · 라이브러리 빌드)과
 * 점검 스크립트가 같은 값을 쓴다. 세 저장소에서 같은 파일이다(docs/guides/publishing.md).
 */
export function packageInfo(root) {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

  /** JS 진입점: exports 의 "./x" → src/x.ts ("." 은 index). CSS 와 package.json 은 뺀다. */
  const entries = {};
  for (const [key, value] of Object.entries(pkg.exports)) {
    if (typeof value !== 'object') continue;
    const name = key === '.' ? 'index' : key.slice(2);
    entries[name] = resolve(root, 'src', `${name}.ts`);
  }

  /** 라이브러리가 묶지 않고 소비자에게 맡기는 패키지. */
  const externals = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
  ];

  return {
    name: pkg.name,
    version: pkg.version,
    entries,
    externals,
    devPort: pkg.config.devPort,
    previewPort: pkg.config.previewPort,
    demoChunkGroups: chunkGroups(pkg.config.demoChunks ?? {}),
    demoChunkSizeWarningLimit: pkg.config.demoChunkSizeWarningLimit ?? 500,
  };
}

const escapeRegExp = text => text.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&');

/**
 * 데모 앱 빌드의 `codeSplitting.groups`. `config.demoChunks` 는 덩어리 이름 → 패키지 경로 목록이다(예:
 * `{"three": ["three/build"]}` 는 `node_modules/three/build/` 아래를 `three` 덩어리로 뗀다). 덩어리를 하나라도
 * 떼면 React 를 맨 앞에 둔다. 앞의 그룹이 먼저 가져가므로, 그러지 않으면 뒤 그룹이 의존성인 React 까지 끌어가고 첫
 * 화면이 그 덩어리를 받는다. 저장소마다 무엇을 왜 떼는지는 docs/guides/demo-app.md 의 "덩어리" 에 있다.
 */
function chunkGroups(demoChunks) {
  const groups = Object.entries(demoChunks).map(([name, paths]) => {
    const alternatives = paths.map(path =>
      path.split('/').map(escapeRegExp).join('[\\\\/]')
    );
    return {
      name,
      test: new RegExp(`node_modules[\\\\/](?:${alternatives.join('|')})[\\\\/]`),
    };
  });
  if (groups.length === 0) return [];
  return [
    {name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/},
    ...groups,
  ];
}

/** 패키지 이름 또는 그 하위 경로인가. */
export function isExternal(id, externals) {
  return externals.some(name => id === name || id.startsWith(`${name}/`));
}

/**
 * 데모 앱 · 시험 · Storybook 이 패키지 이름으로 가져오는 것을 src/ 로 잇는 별칭. 데모는 공개 진입점만 쓴다
 * (docs/guides/demo-app.md).
 */
export function packageAliases(root) {
  const {name} = packageInfo(root);
  const escaped = name.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&');
  return [
    {
      find: new RegExp(`^${escaped}/style\\.css$`),
      replacement: resolve(root, 'src/styles/index.css'),
    },
    {
      find: new RegExp(`^${escaped}/theme\\.css$`),
      replacement: resolve(root, 'src/styles/theme.css'),
    },
    {find: new RegExp(`^${escaped}$`), replacement: resolve(root, 'src/index.ts')},
    {
      find: new RegExp(`^${escaped}/(.+)$`),
      replacement: `${resolve(root, 'src')}/$1.ts`,
    },
    {find: /^@\//, replacement: `${resolve(root, 'src')}/`},
    {find: /^~\//, replacement: `${resolve(root, 'demo')}/`},
  ];
}
