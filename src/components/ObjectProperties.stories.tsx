import ObjectProperties from '@/components/ObjectProperties';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/ObjectProperties',
  component: ObjectProperties,
  tags: ['autodocs'],
} satisfies Meta<typeof ObjectProperties>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Rectangle: Story = {
  args: {
    annotation: {
      id: 'a1',
      serverId: null,
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 120, y: 60, width: 200, height: 140, rotation: 0},
      isLocked: false,
      isHidden: false,
    },
  },
};

export const Polygon: Story = {
  args: {
    annotation: {
      id: 'a1',
      serverId: null,
      classId: 'c1',
      geometryType: 'polygon',
      geometry: {
        exterior: [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
      },
      isLocked: false,
      isHidden: false,
    },
  },
};
