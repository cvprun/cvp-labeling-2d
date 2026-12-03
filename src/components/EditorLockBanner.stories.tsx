import EditorLockBanner from '@/components/EditorLockBanner';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/EditorLockBanner',
  component: EditorLockBanner,
} satisfies Meta<typeof EditorLockBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Manual: Story = {args: {reason: 'manual'}};

export const Importing: Story = {args: {reason: 'importing'}};
