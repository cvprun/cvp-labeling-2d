import type {ClassDef} from '@/types/dataset';

import ClassesPanel from '@/components/ClassesPanel';

import type {Meta, StoryObj} from '@storybook/react-vite';

const classes: ClassDef[] = [
  {
    id: 'c1',
    dataset_id: 'p1',
    name: 'person',
    color: '#ef4444',
    geometry_type: 'rectangle',
    hotkey: '1',
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'c2',
    dataset_id: 'p1',
    name: 'car',
    color: '#3b82f6',
    geometry_type: 'polygon',
    hotkey: '2',
    settings: {},
    sort_order: 1,
    created_at: '',
    updated_at: '',
  },
];

const meta = {
  title: 'Editor2D/ClassesPanel',
  component: ClassesPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof ClassesPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {classes: []},
};

export const WithClasses: Story = {
  args: {classes, activeClassId: 'c1'},
};

const labelClasses: ClassDef[] = [
  {
    id: 'l1',
    dataset_id: 'p1',
    name: 'cat',
    color: '#22c55e',
    geometry_type: 'classification',
    hotkey: '1',
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'l2',
    dataset_id: 'p1',
    name: 'dog',
    color: '#f59e0b',
    geometry_type: 'classification',
    hotkey: '2',
    settings: {},
    sort_order: 1,
    created_at: '',
    updated_at: '',
  },
];

/** classification classes label the sample; two labels coexist (multi-label). */
export const ClassificationLabels: Story = {
  args: {
    classes: labelClasses,
    labeledClassIds: ['l1'],
    onToggleLabel: () => {},
  },
};

/** A dataset mixing shape classes with sample-level labels. */
export const MixedShapesAndLabels: Story = {
  args: {
    classes: [...classes, ...labelClasses],
    activeClassId: 'c1',
    labeledClassIds: ['l2'],
    onToggleLabel: () => {},
  },
};
