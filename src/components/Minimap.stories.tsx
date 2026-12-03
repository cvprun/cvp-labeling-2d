import Minimap from '@/components/Minimap';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/Minimap',
  component: Minimap,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div
        style={{position: 'relative', width: 600, height: 400, background: '#0f172a'}}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Minimap>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    imageUrl:
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format',
    imageSize: {width: 1600, height: 900},
    stageSize: {width: 600, height: 400},
    scale: 0.4,
    position: {x: -200, y: -100},
  },
};

export const Square: Story = {
  args: {
    imageUrl:
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format',
    imageSize: {width: 1000, height: 1000},
    stageSize: {width: 600, height: 400},
    scale: 0.5,
    position: {x: -100, y: -50},
  },
};
