import type {Sample, SampleStatus} from '@/types/dataset';

import EditorHeader from '@/components/EditorHeader';
import {createFakeHost} from '@/host/fake-host';
import EditorHostProvider from '@/host/HostProvider';

import type {Meta, StoryObj} from '@storybook/react-vite';

const STATUSES: SampleStatus[] = ['reviewed', 'labeled', 'in_progress', 'unlabeled'];

const samples: Sample[] = Array.from({length: 128}, (_, i) => ({
  id: `s${i + 1}`,
  dataset_id: 'ds1',
  name: `frame_${String(i + 1).padStart(3, '0')}.jpg`,
  sample_type: 'image',
  storage_key: `k${i + 1}`,
  mime_type: 'image/jpeg',
  file_size: 1,
  width: 640,
  height: 480,
  duration: null,
  frame_count: null,
  metadata: {},
  status: STATUSES[Math.min(3, Math.floor(i / 32))],
  created_by: null,
  created_at: '2026-10-21T00:00:00Z',
  updated_at: '2026-10-21T00:00:00Z',
}));

// 스토리에는 서버가 없어 썸네일은 아이콘으로 남는다.
const HOST = createFakeHost();

const meta = {
  title: 'Editor2D/EditorHeader',
  component: EditorHeader,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <EditorHostProvider host={HOST}>
        <Story />
      </EditorHostProvider>
    ),
  ],
  args: {
    onBack: () => {},
    onStatusChange: () => {},
    onSelectSample: () => {},
  },
} satisfies Meta<typeof EditorHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Clean: Story = {
  args: {
    saveState: 'clean',
    status: 'unlabeled',
    samples,
    currentIndex: 0,
    hasNext: true,
    position: '1 / 128',
  },
};

export const Dirty: Story = {
  args: {
    saveState: 'dirty',
    status: 'in_progress',
    canUndo: true,
    samples,
    currentIndex: 1,
    hasNext: true,
    hasPrevious: true,
    position: '2 / 128',
  },
};

export const Saving: Story = {
  args: {saveState: 'saving', status: 'labeled', title: 'frame_001.jpg'},
};

/** 샘플 목록 없이 제목과 위치만 받은 경우 — 단추 대신 글자 칸이 묶음 가운데 든다. */
export const WithoutSamples: Story = {
  args: {
    saveState: 'clean',
    status: 'reviewed',
    title: 'frame_001.jpg',
    position: '1 / 128',
    hasNext: true,
  },
};
