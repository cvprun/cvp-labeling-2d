import {useState} from 'react';

import {createBitmap, encodeRLE} from '@/lib/bitmap';

import type {EditorAnnotation} from '@/store/annotation-editor';
import type {BitmapGeometry, ClassDef} from '@/types/dataset';

import CanvasViewport from '@/components/CanvasViewport';

import type {Meta, StoryObj} from '@storybook/react-vite';

const classes: ClassDef[] = [
  {
    id: 'c1',
    dataset_id: 'p1',
    name: 'person',
    color: '#ef4444',
    geometry_type: 'rectangle',
    hotkey: null,
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'c2',
    dataset_id: 'p1',
    name: 'road',
    color: '#22c55e',
    geometry_type: 'bitmap',
    hotkey: null,
    settings: {},
    sort_order: 1,
    created_at: '',
    updated_at: '',
  },
];

function maskAnnotation(id: string, geometry: BitmapGeometry): EditorAnnotation {
  return {
    id,
    serverId: null,
    classId: 'c2',
    geometryType: 'bitmap',
    geometry,
    isLocked: false,
    isHidden: false,
  };
}

/** `origin` 에서 `width` x `height` 를 모두 채운 마스크. */
function filledMask(
  origin: [number, number],
  width: number,
  height: number
): BitmapGeometry {
  const bitmap = createBitmap(width, height);
  bitmap.data.fill(1);
  return {origin, width, height, data: encodeRLE(bitmap)};
}

const meta = {
  title: 'Editor2D/CanvasViewport',
  component: CanvasViewport,
  tags: ['autodocs'],
  parameters: {layout: 'fullscreen'},
} satisfies Meta<typeof CanvasViewport>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EmptyStage: Story = {
  args: {
    stageSize: {width: 600, height: 400},
    imageSize: {width: 0, height: 0},
    classes,
  },
};

export const WithRectangle: Story = {
  args: {
    stageSize: {width: 600, height: 400},
    imageSize: {width: 600, height: 400},
    classes,
    activeTool: 'select',
    annotations: [
      {
        id: 'a1',
        serverId: null,
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 40, y: 40, width: 120, height: 80},
        isLocked: false,
        isHidden: false,
      },
    ],
  },
};

/**
 * 브러시 · 지우개 획을 직접 그어 확인한다. 긋는 동안의 미리보기와 놓은 뒤의 마스크가 같은 자리에
 * 같은 모양으로 보여야 한다. 칠한 마스크는 스토리 안의 상태에 쌓인다. Controls 에서 `activeTool` 을
 * `eraser` 로 바꾸면 지우고, `selectedIds` 에 `m1` 을 넣으면 그 마스크에 덧칠한다. 큰 이미지의 속도는
 * `imageSize` 와 `scale` 을 바꿔 본다.
 */
export const BrushStroke: Story = {
  args: {
    stageSize: {width: 600, height: 400},
    imageSize: {width: 600, height: 400},
    classes,
    activeTool: 'brush',
    activeClassId: 'c2',
    brushSize: 24,
    annotations: [maskAnnotation('m1', filledMask([60, 60], 160, 100))],
  },
  render: function BrushPlayground(args) {
    const [annotations, setAnnotations] = useState(args.annotations ?? []);
    return (
      <CanvasViewport
        {...args}
        annotations={annotations}
        onAddBitmap={geometry =>
          setAnnotations(prev => [
            ...prev,
            maskAnnotation(`m${prev.length + 1}`, geometry),
          ])
        }
        onUpdateBitmap={(id, geometry) =>
          setAnnotations(prev => prev.map(a => (a.id === id ? {...a, geometry} : a)))
        }
      />
    );
  },
};
