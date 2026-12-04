import type {DemoSampleSet} from '~/intake/demo-samples';

const coco = (ids: readonly string[]) => ids.map(id => `coco/000000000${id}.jpg`);

/** 2D 데모 샘플(`public/samples/`). labeling.cvp.run 의 공식 데이터셋에서 줄인 파일을 옮겼다. */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'coco8',
    name: 'COCO8',
    files: coco(['009', '025', '030', '034', '036', '042', '049', '061']),
    bytes: 480_271,
    thumb: 'coco/thumbs/000000000049.webp',
    license: 'CC BY 4.0',
    source: 'https://docs.ultralytics.com/datasets/detect/coco8/',
  },
  {
    id: 'coco8Pose',
    name: 'COCO8-pose',
    files: coco(['036', '049', '077', '086', '110', '113', '136', '151']),
    bytes: 413_820,
    thumb: 'coco/thumbs/000000000110.webp',
    license: 'CC BY 4.0',
    source: 'https://docs.ultralytics.com/datasets/pose/coco8-pose/',
  },
];
