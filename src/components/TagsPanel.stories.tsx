import type {TagMeta} from '@/types/dataset';

import TagsPanel from '@/components/TagsPanel';

import type {Meta, StoryObj} from '@storybook/react-vite';

const tagMetas: TagMeta[] = [
  {
    id: 't1',
    dataset_id: 'p1',
    name: 'difficult',
    color: '#ef4444',
    value_type: 'none',
    applicable_to: 'both',
    possible_values: null,
    created_at: '',
    updated_at: '',
  },
  {
    id: 't2',
    dataset_id: 'p1',
    name: 'size',
    color: '#3b82f6',
    value_type: 'oneof',
    applicable_to: 'annotation',
    possible_values: ['small', 'medium', 'large'],
    created_at: '',
    updated_at: '',
  },
  {
    id: 't3',
    dataset_id: 'p1',
    name: 'note',
    color: '#a855f7',
    value_type: 'string',
    applicable_to: 'both',
    possible_values: null,
    created_at: '',
    updated_at: '',
  },
];

const meta = {
  title: 'Editor2D/TagsPanel',
  component: TagsPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof TagsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    title: 'Sample tags',
    tagMetas,
    appliedTags: [],
    availableScope: 'sample',
  },
};

export const WithTags: Story = {
  args: {
    title: 'Object tags',
    tagMetas,
    appliedTags: [
      {id: 'a1', tag_meta_id: 't1', value: null},
      {id: 'a2', tag_meta_id: 't2', value: 'medium'},
      {id: 'a3', tag_meta_id: 't3', value: 'visible'},
    ],
    availableScope: 'annotation',
  },
};
