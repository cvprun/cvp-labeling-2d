import type {DemoSampleSet} from '~/intake/demo-samples';

const coco = (ids: readonly string[]) => ids.map(id => `coco/000000000${id}.jpg`);

/** 동영상 묶음: 동영상 하나와 그 트랙 라벨. 출처는 원본이 있는 Wikimedia Commons 의 파일 쪽이다. */
const video = (name: string, original: string) =>
  ({
    files: [`video/${name}.mp4`, `video/${name}.cvp.json`],
    thumb: `video/thumbs/${name}.webp`,
    source: `https://commons.wikimedia.org/wiki/File:${original}`,
  }) as const;

/**
 * 2D 데모 샘플(`public/samples/`). 카드는 한 줄에 세 장이라 첫 줄이 이미지, 둘째 줄이 동영상이다. 두 줄 모두 물체
 * 상자 · 폴리곤 · 키포인트 순서다.
 *
 * - 이미지(`coco/`): labeling.cvp.run 의 공식 데이터셋에서 줄인 파일을 옮겼다. 라벨 파일은 그 manifest 를
 *   `scripts/official-cvp.mjs` 로 바꾼 것이다(COCO8: 물체 상자, COCO8-seg: 물체 폴리곤, COCO8-pose: COCO 사람
 *   키포인트 17점)
 * - 동영상(`video/`): Wikimedia Commons 의 실사 영상에서 `scripts/video-samples.mjs` 로 자른 6초 동영상과,
 *   `scripts/video-labels.py` 가 모델로 만든 트랙 라벨이다(Traffic: 물체 상자, Ponies-seg: 윤곽 폴리곤,
 *   Workout-pose: COCO 사람 키포인트 17점). 라벨 수는 키프레임 수다
 */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'coco8',
    name: 'COCO8',
    files: [
      ...coco(['009', '025', '030', '034', '036', '042', '049', '061']),
      'coco/coco8.cvp.json',
    ],
    bytes: 485_931,
    labels: 30,
    thumb: 'coco/thumbs/000000000049.webp',
    license: 'CC BY 4.0',
    source: 'https://docs.ultralytics.com/datasets/detect/coco8/',
  },
  {
    id: 'coco8Seg',
    name: 'COCO8-seg',
    files: [
      ...coco(['009', '025', '030', '034', '036', '042', '049', '061']),
      'coco/coco8-seg.cvp.json',
    ],
    bytes: 501_437,
    labels: 30,
    thumb: 'coco/thumbs/000000000061.webp',
    license: 'CC BY 4.0',
    source: 'https://docs.ultralytics.com/datasets/segment/coco8-seg/',
  },
  {
    id: 'coco8Pose',
    name: 'COCO8-pose',
    files: [
      ...coco(['036', '049', '077', '086', '110', '113', '136', '151']),
      'coco/coco8-pose.cvp.json',
    ],
    bytes: 437_849,
    labels: 21,
    thumb: 'coco/thumbs/000000000110.webp',
    license: 'CC BY 4.0',
    source: 'https://docs.ultralytics.com/datasets/pose/coco8-pose/',
  },
  {
    id: 'traffic',
    name: 'Traffic',
    ...video('traffic', 'Temporary_traffic_signal_at_Colonel_By_Drive.webm'),
    bytes: 376_337,
    labels: 93,
    license: 'CC0 1.0',
  },
  {
    id: 'poniesSeg',
    name: 'Ponies-seg',
    ...video('ponies-seg', 'Dartmoor_ponies_(Equus_ferus_caballus).webm'),
    bytes: 695_620,
    labels: 160,
    license: 'CC BY 2.0',
  },
  {
    id: 'workoutPose',
    name: 'Workout-pose',
    ...video('workout-pose', 'Jumping_Jacks-GcfADxQr0kI.webm'),
    bytes: 651_707,
    labels: 179,
    license: 'CC BY 3.0',
  },
];
