import ToolSidebar from '@/components/ToolSidebar';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/ToolSidebar',
  component: ToolSidebar,
  tags: ['autodocs'],
} satisfies Meta<typeof ToolSidebar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {activeTool: 'select'},
};

export const RectangleActive: Story = {
  args: {activeTool: 'rectangle'},
};

export const PolygonActive: Story = {
  args: {activeTool: 'polygon'},
};

// Right-click the rectangle or polygon buttons to open the class picker.
export const WithClassMenu: Story = {
  args: {
    activeTool: 'rectangle',
    activeClassId: 'c1',
    toolClassOptions: {
      rectangle: [
        {id: 'c1', name: 'Car', color: '#ef4444', hotkey: '1'},
        {id: 'c2', name: 'Truck', color: '#22c55e', hotkey: '2'},
      ],
      polygon: [{id: 'c3', name: 'Road', color: '#3b82f6', hotkey: null}],
    },
  },
};

// Right-click the rectangle button: the list scrolls and the filter input
// narrows it as you type.
export const WithManyClasses: Story = {
  args: {
    activeTool: 'rectangle',
    activeClassId: 'c7',
    toolClassOptions: {
      rectangle: Array.from({length: 30}, (_, i) => ({
        id: `c${i}`,
        name: `Class ${i}`,
        color: `hsl(${(i * 47) % 360} 70% 50%)`,
        hotkey: i < 9 ? String(i + 1) : null,
      })),
    },
  },
};
