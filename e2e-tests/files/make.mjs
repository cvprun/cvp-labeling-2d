/**
 * E2E 준비물을 만든다(`./node e2e-tests/files/make.mjs`). 결과 파일을 커밋한다. ffmpeg 가 필요하다(만든 파일만
 * 쓰는 시험에는 필요 없다).
 *
 * - street.png · bars.png: 640 × 480 시험 패턴(ffmpeg `testsrc2` · `smptebars`)
 * - clip.mp4: 320 × 240, 30 fps, 2초(60 프레임). 코덱은 VP9 다. Playwright 의 Chromium 은 H.264 를 풀지 못한다
 *   - `ffmpeg -f lavfi -i testsrc=size=320x240:rate=30 -t 2 -c:v libvpx-vp9 -b:v 200k -pix_fmt yuv420p -f mp4 clip.mp4`
 * - scan.tiff: 모르는 형식(데모가 건너뛴다)
 * - broken.png: 이름만 PNG 인 파일(브라우저가 풀지 못해 "읽기 실패" 로 건너뛴다)
 */
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

const DIR = import.meta.dirname;

function ffmpeg(...args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    cwd: DIR,
    stdio: 'inherit',
  });
}

ffmpeg(
  '-f',
  'lavfi',
  '-i',
  'testsrc2=size=640x480:rate=1',
  '-frames:v',
  '1',
  'street.png'
);
ffmpeg(
  '-f',
  'lavfi',
  '-i',
  'smptebars=size=640x480:rate=1',
  '-frames:v',
  '1',
  'bars.png'
);
ffmpeg(
  '-f',
  'lavfi',
  '-i',
  'testsrc=size=320x240:rate=30',
  '-t',
  '2',
  '-c:v',
  'libvpx-vp9',
  '-b:v',
  '200k',
  '-pix_fmt',
  'yuv420p',
  // 만든 시각 등 바뀌는 메타데이터를 빼 다시 만들어도 같은 파일이 나오게 한다.
  '-map_metadata',
  '-1',
  '-fflags',
  '+bitexact',
  '-flags:v',
  '+bitexact',
  '-f',
  'mp4',
  'clip.mp4'
);
// TIFF 머리(리틀 엔디안)만 있는 파일.
writeFileSync(
  join(DIR, 'scan.tiff'),
  new Uint8Array([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0])
);
writeFileSync(join(DIR, 'broken.png'), 'not a png\n');
