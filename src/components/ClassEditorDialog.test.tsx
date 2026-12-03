import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

import ClassEditorDialog from '@/components/ClassEditorDialog';

describe('ClassEditorDialog', () => {
  it('does not render when closed', () => {
    render(<ClassEditorDialog open={false} />);
    expect(screen.queryByText('classManager.createTitle')).not.toBeInTheDocument();
  });

  it('renders create title in create mode', () => {
    render(<ClassEditorDialog open={true} mode="create" />);
    expect(screen.getByText('classManager.createTitle')).toBeInTheDocument();
  });

  it('renders edit title in edit mode', () => {
    render(<ClassEditorDialog open={true} mode="edit" />);
    expect(screen.getByText('classManager.editTitle')).toBeInTheDocument();
  });

  it('renders name input with provided value', () => {
    render(<ClassEditorDialog open={true} name="Car" />);
    expect(screen.getByRole('textbox', {name: 'classManager.name'})).toHaveValue('Car');
  });

  it('calls onNameChange when typing in name input', async () => {
    const onNameChange = vi.fn();
    render(<ClassEditorDialog open={true} name="" onNameChange={onNameChange} />);
    const input = screen.getByRole('textbox', {name: 'classManager.name'});
    await userEvent.type(input, 'Dog');
    expect(onNameChange).toHaveBeenCalled();
  });

  it('selects a digit hotkey when its button is clicked', async () => {
    const onHotkeyChange = vi.fn();
    render(<ClassEditorDialog open={true} hotkey="" onHotkeyChange={onHotkeyChange} />);
    await userEvent.click(screen.getByRole('button', {name: '5'}));
    expect(onHotkeyChange).toHaveBeenCalledWith('5');
  });

  it('clears the hotkey when the selected digit is clicked again', async () => {
    const onHotkeyChange = vi.fn();
    render(
      <ClassEditorDialog open={true} hotkey="5" onHotkeyChange={onHotkeyChange} />
    );
    await userEvent.click(screen.getByRole('button', {name: '5'}));
    expect(onHotkeyChange).toHaveBeenCalledWith('');
  });

  it('disables hotkey digits already used by other classes', () => {
    render(<ClassEditorDialog open={true} hotkey="" usedHotkeys={['3']} />);
    expect(screen.getByRole('button', {name: '3'})).toBeDisabled();
    expect(screen.getByRole('button', {name: '4'})).not.toBeDisabled();
  });

  it('calls onSubmit when save button is clicked', async () => {
    const onSubmit = vi.fn();
    render(<ClassEditorDialog open={true} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', {name: 'classManager.save'}));
    expect(onSubmit).toHaveBeenCalled();
  });

  it('disables save button while submitting', () => {
    render(<ClassEditorDialog open={true} isSubmitting={true} />);
    expect(screen.getByRole('button', {name: /classManager\.save/})).toBeDisabled();
  });

  it('calls onOpenChange when cancel is clicked', async () => {
    const onOpenChange = vi.fn();
    render(<ClassEditorDialog open={true} onOpenChange={onOpenChange} />);
    await userEvent.click(screen.getByRole('button', {name: 'classManager.cancel'}));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('renders all geometry type options in select', async () => {
    render(<ClassEditorDialog open={true} geometryType="rectangle" />);
    await userEvent.click(
      screen.getByRole('combobox', {name: /classManager\.geometry/i})
    );
    expect(screen.getByText('classManager.geometry_polygon')).toBeInTheDocument();
    expect(screen.getByText('classManager.geometry_point')).toBeInTheDocument();
  });

  it('locks the geometry select and shows the notice in edit mode', () => {
    render(<ClassEditorDialog open={true} mode="edit" geometryType="rectangle" />);
    expect(
      screen.getByRole('combobox', {name: /classManager\.geometry/i})
    ).toBeDisabled();
    expect(screen.getByText('classManager.lockedNotice')).toBeInTheDocument();
  });

  it('leaves the geometry select editable and hides the notice in create mode', () => {
    render(<ClassEditorDialog open={true} mode="create" geometryType="rectangle" />);
    expect(
      screen.getByRole('combobox', {name: /classManager\.geometry/i})
    ).not.toBeDisabled();
    expect(screen.queryByText('classManager.lockedNotice')).not.toBeInTheDocument();
  });

  it('shows the preset-inclusive notice for a keypoint class in edit mode', () => {
    render(<ClassEditorDialog open={true} mode="edit" geometryType="keypoints" />);
    expect(screen.getByText('classManager.lockedNoticeWithPreset')).toBeInTheDocument();
    expect(screen.queryByText('classManager.lockedNotice')).not.toBeInTheDocument();
  });

  it('shows the skeleton name read-only from settings in edit mode', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="keypoints"
        skeleton={{presetName: 'COCO', nodes: ['a', 'b'], edges: [[0, 1]]}}
      />
    );
    // No editable/disabled combobox — the preset is a read-only snapshot now.
    expect(
      screen.queryByRole('combobox', {name: /classManager\.skeletonPreset/i})
    ).not.toBeInTheDocument();
    expect(screen.getByText('COCO')).toBeInTheDocument();
  });

  it('falls back to the unknown-preset label when no name is stored', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="keypoints"
        skeleton={{nodes: ['a'], edges: []}}
      />
    );
    expect(screen.getByText('classManager.skeletonPresetUnknown')).toBeInTheDocument();
  });

  it('opens the source preset when it still exists in edit mode', async () => {
    const onOpenPreset = vi.fn();
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="keypoints"
        skeleton={{presetName: 'COCO', nodes: ['a'], edges: []}}
        existingPresetId="p1"
        onOpenPreset={onOpenPreset}
      />
    );
    await userEvent.click(
      screen.getByRole('button', {name: /classManager\.openPreset/i})
    );
    expect(onOpenPreset).toHaveBeenCalledWith('p1');
  });

  it('hides the open-preset link when the source preset is gone', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="keypoints"
        skeleton={{presetName: 'COCO', nodes: ['a'], edges: []}}
        existingPresetId={null}
      />
    );
    expect(
      screen.queryByRole('button', {name: /classManager\.openPreset/i})
    ).not.toBeInTheDocument();
  });

  it('keeps the preset picker enabled in create mode', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="create"
        geometryType="keypoints"
        keypointPresets={[
          {
            id: 'p1',
            name: 'COCO',
            dimensions: 2,
            nodes: [],
            edges: [],
          } as never,
        ]}
      />
    );
    expect(
      screen.getByRole('combobox', {name: /classManager\.skeletonPreset/i})
    ).not.toBeDisabled();
  });

  it('offers the geometries the annotations still fit in edit mode', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="any"
        editableGeometries={['any', 'polygon']}
        geometryUsage={{polygon: 794}}
      />
    );
    expect(screen.getByRole('combobox')).not.toBeDisabled();
    expect(screen.getByText('classManager.geometryChangeNotice')).toBeInTheDocument();
    expect(screen.queryByText('classManager.lockedNotice')).not.toBeInTheDocument();
    expect(screen.getByTestId('class-geometry-usage')).toHaveTextContent(
      'classManager.geometryUsage'
    );
  });

  it('keeps the geometry locked when only the current one fits', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="any"
        editableGeometries={['any']}
        geometryUsage={{polygon: 2, rectangle: 1}}
      />
    );
    expect(screen.getByRole('combobox')).toBeDisabled();
  });

  it('says the class has no annotations yet', () => {
    render(
      <ClassEditorDialog
        open={true}
        mode="edit"
        geometryType="any"
        editableGeometries={['any', 'rectangle', 'polygon']}
        geometryUsage={{}}
      />
    );
    expect(screen.getByTestId('class-geometry-usage')).toHaveTextContent(
      'classManager.geometryUsageNone'
    );
  });
});
