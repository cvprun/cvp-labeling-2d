import ClassEditorDialog from '@/components/ClassEditorDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'Editor2D/ClassEditorDialog',
  component: ClassEditorDialog,
} satisfies Meta<typeof ClassEditorDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Create: Story = {
  args: {
    open: true,
    mode: 'create',
    name: '',
    color: '#007AFF',
    geometryType: 'rectangle',
    hotkey: '',
    onOpenChange: () => {},
    onNameChange: () => {},
    onColorChange: () => {},
    onGeometryTypeChange: () => {},
    onHotkeyChange: () => {},
    onSubmit: () => {},
    isSubmitting: false,
  },
};

export const EditRectangle: Story = {
  args: {
    open: true,
    mode: 'edit',
    name: 'Car',
    color: '#FF9500',
    geometryType: 'rectangle',
    hotkey: '',
    onOpenChange: () => {},
    onNameChange: () => {},
    onColorChange: () => {},
    onGeometryTypeChange: () => {},
    onHotkeyChange: () => {},
    onSubmit: () => {},
    isSubmitting: false,
  },
};

export const WithHotkey: Story = {
  args: {
    open: true,
    mode: 'edit',
    name: 'Person',
    color: '#34C759',
    geometryType: 'polygon',
    hotkey: 'P',
    onOpenChange: () => {},
    onNameChange: () => {},
    onColorChange: () => {},
    onGeometryTypeChange: () => {},
    onHotkeyChange: () => {},
    onSubmit: () => {},
    isSubmitting: false,
  },
};
