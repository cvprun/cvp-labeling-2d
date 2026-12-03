/**
 * npm 에 낼 패키지 점검(`npm run pack:check`). 라이브러리를 새로 빌드한 뒤 아래를 본다
 * (docs/guides/publishing.md). 세 저장소에서 같은 파일이다.
 *
 * 1. publint · attw(타입 진입점) 경고 0
 * 2. tarball 목록: dist-lib/ · package.json · README · LICENSE 만 든다
 * 3. dist-lib 의 JS 가 가져오는 패키지가 모두 dependencies · peerDependencies 에 있다
 * 4. 스모크: tarball 을 풀어 둔 최소 프로젝트에서 진입점마다 tsc 와 vite build 가 경고 없이 통과한다. 조각
 *    크기 경고의 한도는 `package.json` 의 `config.smokeChunkSizeWarningLimit`(kB, 없으면 Vite 기본 500)다
 * 5. 브라우저 스모크: `scripts/pack-smoke-browser.mjs` 가 있는 저장소만(3D 의 워커 · wasm)
 */
import {execFileSync} from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {join, relative, resolve} from 'node:path';

import {isExternal, packageInfo} from './package-info.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const BIN = join(ROOT, 'node_modules', '.bin');
const SMOKE = join(ROOT, '.pack-smoke');
const info = packageInfo(ROOT);
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const chunkLimit = pkg.config?.smokeChunkSizeWarningLimit ?? 500;

/** `npm run` 이 부른 npm 을 그대로 쓴다(없으면 PATH 의 npm). */
function npm(args, options = {}) {
  const cli = process.env.npm_execpath;
  return cli
    ? run(process.execPath, [cli, ...args], options)
    : run('npm', args, options);
}

function run(command, args, options = {}) {
  const file =
    command.includes('/') || command === 'npm' ? command : join(BIN, command);
  return execFileSync(file, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: options.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    ...options,
  });
}

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function fail(message) {
  console.error(`pack:check 실패: ${message}`);
  process.exit(1);
}

console.log('== 라이브러리 빌드');
run(process.execPath, [join(ROOT, 'scripts/build-lib.mjs')]);

console.log('== publint');
run('publint', ['--strict']);

console.log('== attw');
// CSS · package.json 은 타입이 없는 진입점이다.
const plainEntries = Object.keys(pkg.exports)
  .filter(key => typeof pkg.exports[key] !== 'object')
  .map(key => key.slice(2));
run('attw', [
  '--pack',
  '.',
  '--profile',
  'esm-only',
  '--exclude-entrypoints',
  ...plainEntries,
]);

console.log('== tarball 목록');
const [packed] = JSON.parse(
  npm(['pack', '--dry-run', '--json', '--ignore-scripts'], {capture: true})
);
const allowed = /^(dist-lib\/.+|package\.json|README(\.[a-z]+)?\.md|LICENSE)$/;
const stray = packed.files.map(f => f.path).filter(path => !allowed.test(path));
if (stray.length > 0) fail(`tarball 에 들면 안 되는 파일: ${stray.join(', ')}`);
console.log(
  `${packed.files.length}개 파일, ${(packed.size / 1024).toFixed(0)} kB(압축)`
);

console.log('== 가져오는 패키지');
// 패키지 이름에는 공백이 없다(묶인 Emscripten 글루의 `"…from " + size + "…"` 같은 문자열을 거른다).
const BARE = /\b(?:from|import)\s*\(?\s*['"]([^'"./\s][^'"\s]*)['"]/g;
const missing = new Set();
for (const file of walk(join(ROOT, 'dist-lib')).filter(f => f.endsWith('.js'))) {
  for (const match of readFileSync(file, 'utf8').matchAll(BARE)) {
    const id = match[1];
    if (id.startsWith('node:'))
      fail(`${relative(ROOT, file)} 가 Node 내장 모듈(${id})을 가져온다`);
    if (!isExternal(id, info.externals)) missing.add(id);
  }
}
if (missing.size > 0) {
  fail(`dependencies · peerDependencies 에 없는 패키지: ${[...missing].join(', ')}`);
}

console.log('== 스모크(tarball 설치 · tsc · vite build)');
rmSync(SMOKE, {recursive: true, force: true});
const target = join(SMOKE, 'node_modules', ...info.name.split('/'));
mkdirSync(target, {recursive: true});
const tarball = npm(['pack', '--pack-destination', SMOKE, '--ignore-scripts'], {
  capture: true,
})
  .trim()
  .split('\n')
  .pop();
execFileSync('tar', [
  '-xzf',
  join(SMOKE, tarball),
  '-C',
  target,
  '--strip-components=1',
]);

const specifiers = Object.keys(pkg.exports)
  .filter(key => typeof pkg.exports[key] === 'object')
  .map(key => (key === '.' ? info.name : `${info.name}/${key.slice(2)}`));
writeFileSync(
  join(SMOKE, 'main.ts'),
  [
    // 소비자처럼 진입점을 늦게 읽는다(편집기는 첫 화면에 들지 않는다). 덩어리가 진입점마다 나뉜다.
    `import '${info.name}/style.css';`,
    `void Promise.all([${specifiers.map(s => `import('${s}')`).join(', ')}]).then(entries =>`,
    '  console.log(entries.map(entry => Object.keys(entry).length))',
    ');',
    '',
  ].join('\n')
);
writeFileSync(
  join(SMOKE, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      lib: ['ES2023', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      strict: true,
      noEmit: true,
      types: ['vite/client'],
      typeRoots: [join(ROOT, 'node_modules/@types'), join(ROOT, 'node_modules')],
    },
    files: ['main.ts'],
  })
);
writeFileSync(
  join(SMOKE, 'index.html'),
  '<!doctype html><html><body><script type="module" src="/main.ts"></script></body></html>\n'
);
run('tsc', ['-p', join(SMOKE, 'tsconfig.json')]);
execFileSync(
  process.execPath,
  [
    '--input-type=module',
    '-e',
    // 소비자처럼 빌드한다: React 플러그인(의존성의 "use client" 지시문을 처리한다)을 켜고, 의존성은
    // 패키지마다 덩어리를 나눈다(한 덩어리가 Vite 의 500 kB 경고를 넘지 않는다).
    [
      "import {build} from 'vite';",
      "import react from '@vitejs/plugin-react';",
      'const vendor = id => {',
      '  const m = /node_modules[\\\\/]((?:@[^\\\\/]+[\\\\/])?[^\\\\/]+)/.exec(id);',
      "  return m ? 'vendor-' + m[1].replace(/[@\\\\/]/g, '-') : null;",
      '};',
      'await build({',
      '  root: process.cwd(),',
      '  configFile: false,',
      "  logLevel: 'warn',",
      '  plugins: [react()],',
      `  build: {chunkSizeWarningLimit: ${chunkLimit}, rolldownOptions: {output: {codeSplitting: {groups: [{name: vendor, debugName: "vendor", test: /node_modules/}]}}}},`,
      '});',
    ].join('\n'),
  ],
  {cwd: SMOKE, stdio: 'inherit'}
);
const built = walk(join(SMOKE, 'dist'));
console.log(`스모크 빌드: ${built.length}개 파일`);
const browserSmoke = join(ROOT, 'scripts/pack-smoke-browser.mjs');
if (existsSync(browserSmoke)) {
  console.log('== 브라우저 스모크');
  const {default: check} = await import(browserSmoke);
  try {
    await check({root: ROOT, smoke: SMOKE});
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}
rmSync(SMOKE, {recursive: true, force: true});
console.log('pack:check 통과');
