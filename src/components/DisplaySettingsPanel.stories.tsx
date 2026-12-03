import DisplaySettingsPanel from '@/components/DisplaySettingsPanel';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/DisplaySettingsPanel',
  component: DisplaySettingsPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof DisplaySettingsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 2D image/video sample — appearance, overlays and canvas guides. */
export const Default: Story = {
  render: () => (
    <div className="w-72 overflow-y-auto border bg-sidebar">
      <DisplaySettingsPanel />
    </div>
  ),
};
