/**
 * npm 라이브러리 빌드(`npm run build:lib`). dist-lib/ 에 아래를 만든다(docs/guides/publishing.md).
 *
 * 1. JS: vite lib 모드(vite.lib.config.ts). 진입점은 package.json 의 exports 를 따른다
 * 2. 타입 선언: tsc(tsconfig.lib.json). `@/…` 별칭을 상대 경로로 바꾸고 `.js` 확장자를 붙인다
 * 3. CSS: style.css(Tailwind CLI 로 컴파일) · theme.css(Tailwind 소비자용 원본)
 *
 * 세 저장소에서 같은 파일이다.
 */
import {execFileSync} from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'dist-lib');
const BIN = join(ROOT, 'node_modules', '.bin');

function run(command, args) {
  execFileSync(join(BIN, command), args, {cwd: ROOT, stdio: 'inherit'});
}

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/**
 * 선언 파일 `file` 의 상대 · 별칭 경로를 Node ESM 이 읽는 꼴로 바꾼다. `@/x` 는 그 파일에서 본 상대
 * 경로로 바꾸고, 확장자가 없는 상대 경로에는 `.js`(폴더면 `/index.js`)를 붙인다.
 */
export function rewriteSpecifiers(file, source) {
  // tsc 는 `'..'` · `'.'` 처럼 폴더만 적은 경로도 낸다.
  return source.replace(
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(@\/[^'"]*|\.{1,2}(?:\/[^'"]*)?)\2/g,
    (_, lead, quote, specifier) => {
      const target = specifier.startsWith('@/')
        ? join(OUT, specifier.slice(2))
        : resolve(dirname(file), specifier);
      let path = relative(dirname(file), target).split(sep).join('/');
      if (!path.startsWith('.')) path = path === '' ? '.' : `./${path}`;
      if (!/\.(js|json|css)$/.test(path)) {
        path = existsSync(join(target, 'index.d.ts'))
          ? `${path}/index.js`
          : `${path}.js`;
      }
      return `${lead}${quote}${path}${quote}`;
    }
  );
}

rmSync(OUT, {recursive: true, force: true});

run('vite', ['build', '-c', 'vite.lib.config.ts', '--logLevel', 'warn']);

run('tsc', ['-p', 'tsconfig.lib.json']);
for (const file of walk(OUT).filter(f => f.endsWith('.d.ts'))) {
  const source = readFileSync(file, 'utf8');
  const next = rewriteSpecifiers(file, source);
  if (next !== source) writeFileSync(file, next);
}

run('tailwindcss', [
  '-i',
  'src/styles/index.css',
  '-o',
  'dist-lib/style.css',
  '--minify',
]);
copyFileSync(join(ROOT, 'src/styles/theme.css'), join(OUT, 'theme.css'));

const leftovers = walk(OUT)
  .filter(f => f.endsWith('.d.ts'))
  .filter(f => /['"]@\//.test(readFileSync(f, 'utf8')));
if (leftovers.length > 0) {
  console.error(
    `별칭(@/)이 남은 선언 파일: ${leftovers.map(f => relative(ROOT, f)).join(', ')}`
  );
  process.exit(1);
}
console.log(`dist-lib/ 를 만들었다(${walk(OUT).length}개 파일).`);
