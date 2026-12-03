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

import ClassesPanel from '@/components/ClassesPanel';
import type {ClassDef} from '@/types/dataset';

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
];

const labelClasses: ClassDef[] = [
  {
    id: 'l1',
    dataset_id: 'p1',
    name: 'digit-7',
    color: '#22c55e',
    geometry_type: 'classification',
    hotkey: '7',
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
  },
];

describe('ClassesPanel', () => {
  it('renders empty state when no classes', () => {
    render(<ClassesPanel classes={[]} />);
    expect(screen.getByText('annotate.classes.empty')).toBeInTheDocument();
  });

  it('renders class name and hotkey', () => {
    render(<ClassesPanel classes={classes} />);
    expect(screen.getByText('person')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('calls onActiveClassChange when class clicked', async () => {
    const user = userEvent.setup();
    const onActiveClassChange = vi.fn();
    render(
      <ClassesPanel classes={classes} onActiveClassChange={onActiveClassChange} />
    );
    await user.click(screen.getByText('person'));
    expect(onActiveClassChange).toHaveBeenCalledWith('c1');
  });

  it('toggles the sample label instead of the active class for classification', async () => {
    const user = userEvent.setup();
    const onToggleLabel = vi.fn();
    const onActiveClassChange = vi.fn();
    render(
      <ClassesPanel
        classes={labelClasses}
        onToggleLabel={onToggleLabel}
        onActiveClassChange={onActiveClassChange}
      />
    );
    await user.click(screen.getByText('digit-7'));
    expect(onToggleLabel).toHaveBeenCalledWith('l1');
    expect(onActiveClassChange).not.toHaveBeenCalled();
  });

  it('marks a classification row pressed while it labels the sample', () => {
    const {rerender} = render(
      <ClassesPanel classes={labelClasses} onToggleLabel={vi.fn()} />
    );
    expect(
      screen.getByRole('button', {pressed: false, name: /digit-7/})
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('annotate.classes.labeled')).not.toBeInTheDocument();

    rerender(
      <ClassesPanel
        classes={labelClasses}
        labeledClassIds={['l1']}
        onToggleLabel={vi.fn()}
      />
    );
    expect(
      screen.getByRole('button', {pressed: true, name: /digit-7/})
    ).toBeInTheDocument();
    expect(screen.getByLabelText('annotate.classes.labeled')).toBeInTheDocument();
  });

  it('ignores labeledClassIds for shape classes', () => {
    render(
      <ClassesPanel
        classes={classes}
        labeledClassIds={['c1']}
        onToggleLabel={vi.fn()}
      />
    );
    expect(screen.queryByLabelText('annotate.classes.labeled')).not.toBeInTheDocument();
  });
});
