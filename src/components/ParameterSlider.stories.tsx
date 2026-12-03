import {useState} from 'react';

import ParameterSlider from '@/components/ParameterSlider';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/ParameterSlider',
  component: ParameterSlider,
  tags: ['autodocs'],
} satisfies Meta<typeof ParameterSlider>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled(initial: number) {
  const [value, setValue] = useState(initial);
  return (
    <div className="w-80 space-y-4 p-4">
      <ParameterSlider
        label="Focal length"
        unit="mm"
        min={4}
        max={150}
        step={1}
        value={value}
        onChange={setValue}
      />
      <p className="text-sm">Current: {value}</p>
    </div>
  );
}

export const Default: Story = {
  args: {label: 'Demo', min: 0, max: 100, value: 25, unit: 'mm'},
  render: () => Controlled(25),
};

export const Decimal: Story = {
  args: {label: 'F-number', min: 1, max: 32, value: 2.8, step: 0.1, precision: 1},
};

export const Disabled: Story = {
  args: {label: 'Locked', min: 0, max: 100, value: 50, disabled: true},
};
