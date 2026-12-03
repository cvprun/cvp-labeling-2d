import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

import TagMetaEditorDialog from '@/components/TagMetaEditorDialog';
import type {TagMeta} from '@/types/dataset';

const TAG: TagMeta = {
  id: 'tag-1',
  dataset_id: 'ds-1',
  name: 'difficult',
  color: '#808080',
  value_type: 'none',
  applicable_to: 'both',
  possible_values: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('TagMetaEditorDialog', () => {
  it('renders create title in create mode', () => {
    render(
      <TagMetaEditorDialog
        open
        mode="create"
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.getByText('tagManager.createTitle')).toBeInTheDocument();
  });

  it('locks value type and scope and shows the notice in edit mode', () => {
    render(
      <TagMetaEditorDialog
        open
        mode="edit"
        initial={TAG}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    // Both structural selects (value type + scope) are disabled while editing.
    const combos = screen.getAllByRole('combobox');
    expect(combos).toHaveLength(2);
    combos.forEach(combo => expect(combo).toBeDisabled());
    expect(screen.getByText('tagManager.lockedNotice')).toBeInTheDocument();
  });

  it('locks the choices input for a oneof tag in edit mode', () => {
    render(
      <TagMetaEditorDialog
        open
        mode="edit"
        initial={{
          ...TAG,
          value_type: 'oneof',
          possible_values: ['small', 'large'],
        }}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.getByLabelText('tagManager.possibleValues')).toBeDisabled();
  });

  it('keeps value type and scope editable and hides the notice in create mode', () => {
    render(
      <TagMetaEditorDialog
        open
        mode="create"
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    const combos = screen.getAllByRole('combobox');
    expect(combos).toHaveLength(2);
    combos.forEach(combo => expect(combo).not.toBeDisabled());
    expect(screen.queryByText('tagManager.lockedNotice')).not.toBeInTheDocument();
  });
});
