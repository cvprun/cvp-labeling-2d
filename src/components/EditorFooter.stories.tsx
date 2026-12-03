import EditorFooter from '@/components/EditorFooter';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/EditorFooter',
  component: EditorFooter,
  tags: ['autodocs'],
} satisfies Meta<typeof EditorFooter>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    cursor: {x: 234, y: 567},
    imageSize: {width: 1920, height: 1080},
    annotationCount: 5,
    scale: 1,
    sampleStatus: 'in_progress',
    onScaleChange: () => {},
    onFitToScreen: () => {},
  },
};

/** Read-only readout: without onScaleChange the zoom stays a plain label. */
export const StaticZoom: Story = {
  args: {
    cursor: null,
    imageSize: {width: 640, height: 480},
    annotationCount: 0,
    scale: 0.25,
  },
};
