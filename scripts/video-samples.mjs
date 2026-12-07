/**
 * 데모의 동영상 샘플(`public/samples/video/`)을 Wikimedia Commons 의 원본에서 잘라 만든다. 결과 파일을 커밋한다.
 * ffmpeg(libvpx · libx264 · libwebp)가 필요하다.
 *
 *   ./node scripts/video-samples.mjs <원본 폴더> [출력 폴더]
 *
 * 원본 폴더에는 아래 {@link SAMPLES} 의 `url` 에서 받은 파일을 그 이름 그대로 둔다. 샘플마다 동영상(`<이름>.mp4`)과
 * 카드 그림(`thumbs/<이름>.webp`)이 나온다. 라벨(`<이름>.cvp.json`)은 이 동영상을 읽는 `scripts/video-labels.py` 가
 * 만든다.
 *
 * - 원본의 `start` 초부터 180 프레임을 꺼내 `crop` 으로 자르고 640 × 360 으로 줄인다. 소리는 뺀다
 * - 30 fps, 6초(프레임 0 … 179), H.264(B 프레임 없음, 1초마다 키 프레임). 편집기는 동영상을 30 fps 로 읽으므로
 *   원본의 프레임을 하나씩 30 fps 로 놓는다. 60 fps 인 원본(Traffic)은 한 프레임씩 걸러(`step`) 속도를 지키고,
 *   25 fps 인 원본(Ponies-seg)은 1.2배 빨라진다
 * - 프레임 i 는 i/30 초보다 2 ms 먼저 시작한다. 편집기는 프레임 i 를 i/30 초로 찾아가는데, 브라우저가 이 시각을
 *   마이크로초로 자르면 프레임의 시작보다 앞서 앞 프레임이 보이기 때문이다(i 가 3 으로 나눠 2 가 남을 때). 길이가
 *   6초보다 짧아지지 않도록 마지막 프레임을 한 번 더 넣는다(편집기의 프레임 수는 길이 × 30 을 내린 값이다)
 */
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, statSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {argv, exit, stdout} from 'node:process';

const WIDTH = 640;
const HEIGHT = 360;
const FPS = 30;
const FRAMES = 180;
const THUMB_WIDTH = 512;
/** 프레임을 앞당기는 양. 시간 단위는 1/30000 초라 60 이 2 ms 다. */
const TIME_SCALE = 30000;
const EARLY = 60;

const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons';

/**
 * 샘플. `start` 는 원본에서 자르기 시작하는 시각(초), `step` 은 원본에서 프레임을 꺼내는 간격(없으면 1),
 * `crop` 은 원본에서 남기는 영역(없으면 전체),
 * `thumbFrame` 은 카드 그림으로 쓰는 프레임이고 `thumbCrop` 은 그 프레임에서 남기는 영역이다(카드는 그림의 가운데
 * 띠만 보이므로, 사람의 머리가 잘리지 않게 윗몸만 남긴다). 출처와 라이선스는 `public/samples/LICENSES.md` 에 있다.
 */
const SAMPLES = [
  {
    file: 'traffic',
    url: `${COMMONS}/d/d4/Temporary_traffic_signal_at_Colonel_By_Drive.webm`,
    start: 3.5,
    step: 2,
    crop: {x: 160, y: 0, width: 1600, height: 900},
    thumbFrame: 150,
  },
  {
    file: 'ponies-seg',
    url: `${COMMONS}/c/c4/Dartmoor_ponies_%28Equus_ferus_caballus%29.webm`,
    start: 0,
    thumbFrame: 30,
  },
  {
    file: 'workout-pose',
    url: `${COMMONS}/f/f1/Jumping_Jacks-GcfADxQr0kI.webm`,
    start: 6,
    thumbFrame: 45,
    thumbCrop: {x: 120, y: 0, width: 400, height: 225},
  },
];

function ffmpeg(args, input) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], {
    input,
    maxBuffer: 1 << 28,
  });
  if (result.status !== 0) {
    throw new Error(`ffmpeg: ${result.error?.message ?? result.stderr.toString()}`);
  }
  return result.stdout;
}

const RAW = [
  '-f',
  'rawvideo',
  '-pix_fmt',
  'rgb24',
  '-s',
  `${WIDTH}x${HEIGHT}`,
  '-r',
  String(FPS),
  '-i',
  '-',
];

/** 원본에서 프레임을 꺼낸다(RGB, 640 × 360). 색 정보가 없는 원본은 BT.709 로 읽는다. */
function decode(path, {start, step = 1, crop}) {
  const filters = [
    step > 1 && `select=not(mod(n\\,${step}))`,
    crop && `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`,
    `scale=${WIDTH}:${HEIGHT}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:in_range=tv`,
  ].filter(Boolean);
  const bytes = ffmpeg([
    '-ss',
    String(start),
    '-i',
    path,
    '-an',
    '-vf',
    filters.join(','),
    '-fps_mode',
    'passthrough',
    '-frames:v',
    String(FRAMES),
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    '-',
  ]);
  const size = WIDTH * HEIGHT * 3;
  if (bytes.length !== size * FRAMES) {
    throw new Error(
      `${path}: 프레임이 ${bytes.length / size}개다(${FRAMES}개여야 한다)`
    );
  }
  return Array.from({length: FRAMES}, (_, i) =>
    bytes.subarray(i * size, (i + 1) * size)
  );
}

function encodeVideo(frames, path) {
  const tick = TIME_SCALE / FPS;
  ffmpeg(
    [
      '-y',
      ...RAW,
      '-vf',
      [
        'scale=out_color_matrix=bt709:out_range=tv',
        'format=yuv420p',
        `settb=1/${TIME_SCALE}`,
        `setpts=max(0\\,N*${tick}-${EARLY})`,
      ].join(','),
      '-fps_mode',
      'passthrough',
      '-enc_time_base',
      `1/${TIME_SCALE}`,
      '-c:v',
      'libx264',
      '-preset',
      'veryslow',
      '-crf',
      '25',
      '-profile:v',
      'high',
      '-bf',
      '0',
      '-g',
      String(FPS),
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-video_track_timescale',
      String(TIME_SCALE),
      '-movflags',
      '+faststart',
      // 만든 시각 등 바뀌는 메타데이터를 빼 다시 만들어도 같은 파일이 나오게 한다.
      '-map_metadata',
      '-1',
      '-fflags',
      '+bitexact',
      '-flags:v',
      '+bitexact',
      path,
    ],
    Buffer.concat([...frames, frames.at(-1)])
  );
}

function encodeThumb(frame, crop, path) {
  const filters = [
    crop && `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`,
    `scale=${THUMB_WIDTH}:-2:flags=lanczos`,
  ].filter(Boolean);
  ffmpeg(
    [
      '-y',
      ...RAW,
      '-frames:v',
      '1',
      '-vf',
      filters.join(','),
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      '-map_metadata',
      '-1',
      '-fflags',
      '+bitexact',
      path,
    ],
    frame
  );
}

const sourceOf = (dir, sample) =>
  join(dir, decodeURIComponent(sample.url.slice(sample.url.lastIndexOf('/') + 1)));

if (!argv[2]) {
  stdout.write('사용법: ./node scripts/video-samples.mjs <원본 폴더> [출력 폴더]\n');
  for (const sample of SAMPLES) stdout.write(`  ${sample.url}\n`);
  exit(1);
}
const SOURCE_DIR = resolve(argv[2]);
const OUT_DIR = resolve(
  argv[3] ?? join(import.meta.dirname, '..', 'public', 'samples', 'video')
);

const missing = SAMPLES.filter(sample => !existsSync(sourceOf(SOURCE_DIR, sample)));
if (missing.length > 0) {
  stdout.write(`원본이 없다. ${SOURCE_DIR} 에 받아 둔다.\n`);
  for (const sample of missing) stdout.write(`  ${sample.url}\n`);
  exit(1);
}

mkdirSync(join(OUT_DIR, 'thumbs'), {recursive: true});
for (const sample of SAMPLES) {
  const video = join(OUT_DIR, `${sample.file}.mp4`);
  const frames = decode(sourceOf(SOURCE_DIR, sample), sample);
  encodeVideo(frames, video);
  encodeThumb(
    frames[sample.thumbFrame],
    sample.thumbCrop,
    join(OUT_DIR, 'thumbs', `${sample.file}.webp`)
  );
  stdout.write(`${sample.file}: ${statSync(video).size} 바이트\n`);
}
