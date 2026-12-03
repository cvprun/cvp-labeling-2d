import type {ClassDef} from '@/types/dataset';

import ObjectsPanel from '@/components/ObjectsPanel';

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
  title: 'Editor2D/ObjectsPanel',
  component: ObjectsPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof ObjectsPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {annotations: [], classes},
};

export const WithObjects: Story = {
  args: {
    classes,
    annotations: [
      {
        id: 'a1',
        serverId: null,
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 10, height: 10},
        isLocked: false,
        isHidden: false,
      },
      {
        id: 'a2',
        serverId: null,
        classId: 'c2',
        geometryType: 'polygon',
        geometry: {exterior: []},
        isLocked: true,
        isHidden: false,
      },
    ],
    selectedIds: ['a1'],
  },
};

// Video multi-selection: the summary bar exposes Merge into track / Detach.
export const VideoTrackActions: Story = {
  args: {
    classes,
    isVideo: true,
    annotations: [
      {
        id: 'a1',
        serverId: null,
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 10, height: 10},
        isLocked: false,
        isHidden: false,
        frameIndex: 0,
      },
      {
        id: 'a2',
        serverId: null,
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 20, y: 8, width: 10, height: 10},
        isLocked: false,
        isHidden: false,
        frameIndex: 4,
      },
    ],
    selectedIds: ['a1', 'a2'],
    onMergeTrack: () => {},
    onDetachTrack: () => {},
  },
};

const labelClasses: ClassDef[] = [
  ...classes,
  {
    id: 'lc1',
    dataset_id: 'p1',
    name: 'cat',
    color: '#22c55e',
    geometry_type: 'classification',
    hotkey: '3',
    settings: {},
    sort_order: 2,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'lc2',
    dataset_id: 'p1',
    name: 'indoor',
    color: '#f59e0b',
    geometry_type: 'classification',
    hotkey: '4',
    settings: {},
    sort_order: 3,
    created_at: '',
    updated_at: '',
  },
];

/** Sample-level labels sit above the object list as removable chips. */
export const WithSampleLabels: Story = {
  args: {
    classes: labelClasses,
    annotations: [
      {
        id: 'a1',
        serverId: null,
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 10, height: 10},
        isLocked: false,
        isHidden: false,
      },
      {
        id: 'l1',
        serverId: null,
        classId: 'lc1',
        geometryType: 'classification',
        geometry: {},
        isLocked: false,
        isHidden: false,
        frameIndex: null,
        trackId: null,
      },
      {
        id: 'l2',
        serverId: null,
        classId: 'lc2',
        geometryType: 'classification',
        geometry: {},
        isLocked: false,
        isHidden: false,
        frameIndex: null,
        trackId: null,
      },
    ],
  },
};

/** A pure classification sample: labels only, no shapes to list. */
export const LabelsOnly: Story = {
  args: {
    classes: labelClasses,
    annotations: [
      {
        id: 'l1',
        serverId: null,
        classId: 'lc1',
        geometryType: 'classification',
        geometry: {},
        isLocked: false,
        isHidden: false,
        frameIndex: null,
        trackId: null,
      },
    ],
    selectedIds: ['l1'],
  },
};
