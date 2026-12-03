import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string) => key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import TagsPanel from '@/components/TagsPanel';
import type {TagMeta} from '@/types/dataset';

const tagMetas: TagMeta[] = [
  {
    id: 't1',
    dataset_id: 'p1',
    name: 'difficult',
    color: '#ef4444',
    value_type: 'none',
    applicable_to: 'sample',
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
    applicable_to: 'both',
    possible_values: ['small', 'large'],
    created_at: '',
    updated_at: '',
  },
];

describe('TagsPanel', () => {
  it('renders empty state', () => {
    render(
      <TagsPanel title="Sample tags" tagMetas={tagMetas} availableScope="sample" />
    );
    expect(screen.getByText('annotate.tags.empty')).toBeInTheDocument();
  });

  it('filters tag metas by applicable_to scope', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(
      <TagsPanel
        title="Sample tags"
        tagMetas={tagMetas}
        availableScope="annotation"
        onAdd={onAdd}
      />
    );
    await user.click(screen.getByRole('button', {name: 'annotate.tags.add'}));
    // Only 'size' (applicable_to: both) should appear, not 'difficult' (sample only)
    expect(screen.getByText('size')).toBeInTheDocument();
    expect(screen.queryByText('difficult')).not.toBeInTheDocument();
  });

  it('fires onRemove when × clicked', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(
      <TagsPanel
        title="Sample tags"
        tagMetas={tagMetas}
        availableScope="sample"
        appliedTags={[{id: 'a1', tag_meta_id: 't1', value: null}]}
        onRemove={onRemove}
      />
    );
    await user.click(screen.getByRole('button', {name: 'annotate.tags.remove'}));
    expect(onRemove).toHaveBeenCalledWith('a1');
  });
});
