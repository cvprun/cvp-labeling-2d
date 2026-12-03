import {useState} from 'react';

import ColorPicker, {ColorPickerPanel} from '@/components/ColorPicker';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/ColorPicker',
  component: ColorPicker,
  tags: ['autodocs'],
} satisfies Meta<typeof ColorPicker>;

export default meta;

type Story = StoryObj<typeof meta>;

function TriggerDemo() {
  const [color, setColor] = useState('#007AFF');
  return (
    <div className="w-64">
      <ColorPicker value={color} onChange={setColor} label="Color" />
      <p className="mt-2 font-mono text-xs text-muted-foreground">{color}</p>
    </div>
  );
}

function PanelDemo() {
  const [color, setColor] = useState('#34C759');
  return (
    <div className="w-64 rounded-lg border p-3">
      <ColorPickerPanel value={color} onChange={setColor} label="Color" />
    </div>
  );
}

export const Default: Story = {
  args: {value: '#007AFF', onChange: () => {}},
  render: () => <TriggerDemo />,
};

export const InlinePanel: Story = {
  args: {value: '#34C759', onChange: () => {}},
  render: () => <PanelDemo />,
};
