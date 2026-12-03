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

import ObjectsPanel from '@/components/ObjectsPanel';
import type {EditorAnnotation} from '@/store/annotation-editor';
import type {ClassDef} from '@/types/dataset';

const classes: ClassDef[] = [
  {
    id: 'c1',
    dataset_id: 'p1',
    name: 'person',
    color: '#ef4444',
    geometry_type: 'rectangle',
    hotkey: null,
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
  },
];

const annotations: EditorAnnotation[] = [
  {
    id: 'a1',
    serverId: null,
    classId: 'c1',
    geometryType: 'rectangle',
    geometry: {x: 0, y: 0, width: 10, height: 10},
    isLocked: false,
    isHidden: false,
  },
];

describe('ObjectsPanel', () => {
  it('renders empty state when no annotations', () => {
    render(<ObjectsPanel annotations={[]} classes={classes} />);
    expect(screen.getByText('annotate.objects.empty')).toBeInTheDocument();
  });

  it('renders annotation with class name', () => {
    render(<ObjectsPanel annotations={annotations} classes={classes} />);
    expect(screen.getByText('person')).toBeInTheDocument();
  });

  it('fires onSelectionChange when annotation row clicked', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <ObjectsPanel
        annotations={annotations}
        classes={classes}
        onSelectionChange={onSelectionChange}
      />
    );
    await user.click(screen.getByText('person'));
    expect(onSelectionChange).toHaveBeenCalledWith(['a1']);
  });

  it('fires onSetHidden when the hide button is clicked', async () => {
    const user = userEvent.setup();
    const onSetHidden = vi.fn();
    render(
      <ObjectsPanel
        annotations={annotations}
        classes={classes}
        onSetHidden={onSetHidden}
      />
    );
    await user.click(screen.getByRole('button', {name: 'annotate.objects.hide'}));
    expect(onSetHidden).toHaveBeenCalledWith(['a1'], true);
  });

  it('unfolds inline properties under a row via its chevron', async () => {
    const user = userEvent.setup();
    const renderObjectProperties = vi.fn((a: EditorAnnotation) => (
      <div data-testid={`props-${a.id}`} />
    ));
    render(
      <ObjectsPanel
        annotations={annotations}
        classes={classes}
        renderObjectProperties={renderObjectProperties}
      />
    );
    // Folded by default: nothing rendered yet.
    expect(screen.queryByTestId('props-a1')).not.toBeInTheDocument();
    const chevron = screen.getByRole('button', {
      name: 'annotate.objects.showProperties',
    });
    await user.click(chevron);
    expect(screen.getByTestId('props-a1')).toBeInTheDocument();
    // The same button folds it back.
    await user.click(
      screen.getByRole('button', {name: 'annotate.objects.hideProperties'})
    );
    expect(screen.queryByTestId('props-a1')).not.toBeInTheDocument();
  });

  it('hides the fold chevron when no property renderer is wired', () => {
    render(<ObjectsPanel annotations={annotations} classes={classes} />);
    expect(
      screen.queryByRole('button', {name: 'annotate.objects.showProperties'})
    ).not.toBeInTheDocument();
  });

  it('selects and unfolds a row on double-click', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <ObjectsPanel
        annotations={annotations}
        classes={classes}
        onSelectionChange={onSelectionChange}
        renderObjectProperties={a => <div data-testid={`props-${a.id}`} />}
      />
    );
    await user.dblClick(screen.getByText('person'));
    expect(onSelectionChange).toHaveBeenCalledWith(['a1']);
    expect(screen.getByTestId('props-a1')).toBeInTheDocument();
  });

  it('shows Merge into track for a same-type multi-selection in video mode', async () => {
    const user = userEvent.setup();
    const onMergeTrack = vi.fn();
    const two: EditorAnnotation[] = [
      {...annotations[0], id: 'a1', frameIndex: 0},
      {...annotations[0], id: 'a2', frameIndex: 3},
    ];
    render(
      <ObjectsPanel
        annotations={two}
        classes={classes}
        selectedIds={['a1', 'a2']}
        isVideo
        onMergeTrack={onMergeTrack}
      />
    );
    await user.click(screen.getByRole('button', {name: 'annotate.track.merge'}));
    expect(onMergeTrack).toHaveBeenCalledWith(['a1', 'a2']);
  });

  it('shows Detach when a tracked object is selected, hides Merge for one object', () => {
    render(
      <ObjectsPanel
        annotations={[{...annotations[0], id: 'a1', frameIndex: 0, trackId: 't1'}]}
        classes={classes}
        selectedIds={['a1']}
        isVideo
        onMergeTrack={vi.fn()}
        onDetachTrack={vi.fn()}
      />
    );
    expect(
      screen.getByRole('button', {name: 'annotate.track.detach'})
    ).toBeInTheDocument();
    // A single selection cannot be merged.
    expect(
      screen.queryByRole('button', {name: 'annotate.track.merge'})
    ).not.toBeInTheDocument();
  });

  it('hides track actions entirely for a non-video sample', () => {
    render(
      <ObjectsPanel
        annotations={[{...annotations[0], id: 'a1', trackId: 't1'}]}
        classes={classes}
        selectedIds={['a1']}
        onMergeTrack={vi.fn()}
        onDetachTrack={vi.fn()}
      />
    );
    expect(
      screen.queryByRole('button', {name: 'annotate.track.detach'})
    ).not.toBeInTheDocument();
  });

  it('folds a track (2+ keyframes) into a collapsible group in video mode', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const track: EditorAnnotation[] = [
      {...annotations[0], id: 'k0', frameIndex: 0, trackId: 't1'},
      {...annotations[0], id: 'k1', frameIndex: 5, trackId: 't1'},
    ];
    render(
      <ObjectsPanel
        annotations={track}
        classes={classes}
        isVideo
        currentFrame={0}
        onSelectionChange={onSelectionChange}
      />
    );
    // A keyframe-count badge marks the group header; frames show as sub-items.
    expect(screen.getByText(/annotate\.track\.keyframes/)).toBeInTheDocument();
    expect(screen.getByText('f0')).toBeInTheDocument();
    expect(screen.getByText('f5')).toBeInTheDocument();
    // Collapsing the track hides the keyframe sub-items.
    await user.click(screen.getByRole('button', {name: 'annotate.objects.collapse'}));
    expect(screen.queryByText('f5')).not.toBeInTheDocument();
  });

  it('clicking a track header selects all of its keyframes', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const track: EditorAnnotation[] = [
      {...annotations[0], id: 'k0', frameIndex: 0, trackId: 't1'},
      {...annotations[0], id: 'k1', frameIndex: 5, trackId: 't1'},
    ];
    render(
      <ObjectsPanel
        annotations={track}
        classes={classes}
        isVideo
        currentFrame={0}
        onSelectionChange={onSelectionChange}
      />
    );
    // The header label ("person") selects the whole track.
    await user.click(screen.getByText('person'));
    expect(onSelectionChange).toHaveBeenCalledWith(['k0', 'k1']);
  });

  it('keeps a lone tracked object as a flat row (no group)', () => {
    render(
      <ObjectsPanel
        annotations={[{...annotations[0], id: 'a1', frameIndex: 0, trackId: 't1'}]}
        classes={classes}
        isVideo
        currentFrame={0}
      />
    );
    // No collapse control for a one-keyframe track.
    expect(
      screen.queryByRole('button', {name: 'annotate.objects.collapse'})
    ).not.toBeInTheDocument();
  });

  describe('draw order', () => {
    // 3 distinct classes so each row is identifiable by its label.
    const stack: ClassDef[] = ['back', 'middle', 'front'].map((name, i) => ({
      ...classes[0],
      id: `c${i}`,
      name,
    }));
    // Store order is back → front, matching how the canvas draws them.
    const stacked: EditorAnnotation[] = stack.map((c, i) => ({
      ...annotations[0],
      id: `a${i}`,
      classId: c.id,
    }));

    it('lists the front-most object first, like PowerPoint’s selection pane', () => {
      render(<ObjectsPanel annotations={stacked} classes={stack} />);
      const labels = screen
        .getAllByRole('listitem')
        .map(li => li.textContent?.replace(/\s/g, ''));
      expect(labels).toEqual(['front', 'middle', 'back']);
    });

    it('fires onRowContextMenu with the right-clicked object', async () => {
      const user = userEvent.setup();
      const onRowContextMenu = vi.fn();
      render(
        <ObjectsPanel
          annotations={stacked}
          classes={stack}
          onRowContextMenu={onRowContextMenu}
        />
      );
      await user.pointer({
        keys: '[MouseRight]',
        target: screen.getByText('middle'),
      });
      expect(onRowContextMenu).toHaveBeenCalledWith('a1', expect.anything());
    });

    it('shows drag handles only when reordering is possible', () => {
      // A search filter hides the rows a drop would be placed against, and
      // video mode orders itself by frame — no handles in either case.
      const {rerender} = render(
        <ObjectsPanel annotations={stacked} classes={stack} onReorder={vi.fn()} />
      );
      expect(screen.getAllByTestId('object-drag-handle')).toHaveLength(3);

      rerender(<ObjectsPanel annotations={stacked} classes={stack} isVideo />);
      expect(screen.queryByTestId('object-drag-handle')).not.toBeInTheDocument();

      rerender(<ObjectsPanel annotations={stacked} classes={stack} />);
      expect(screen.queryByTestId('object-drag-handle')).not.toBeInTheDocument();
    });
  });

  describe('sample labels', () => {
    const labelClasses: ClassDef[] = [
      ...classes,
      {
        id: 'lc1',
        dataset_id: 'p1',
        name: 'cat',
        color: '#22c55e',
        geometry_type: 'classification',
        hotkey: null,
        settings: {},
        sort_order: 1,
        created_at: '',
        updated_at: '',
      },
      {
        id: 'lc2',
        dataset_id: 'p1',
        name: 'dog',
        color: '#f59e0b',
        geometry_type: 'classification',
        hotkey: null,
        settings: {},
        sort_order: 2,
        created_at: '',
        updated_at: '',
      },
    ];
    const label = (id: string, classId: string): EditorAnnotation => ({
      id,
      serverId: null,
      classId,
      geometryType: 'classification',
      geometry: {},
      isLocked: false,
      isHidden: false,
      frameIndex: null,
      trackId: null,
    });
    const labels = [label('l1', 'lc1'), label('l2', 'lc2')];

    it('lists labels in their own group, out of the object list', () => {
      render(
        <ObjectsPanel
          annotations={[...annotations, ...labels]}
          classes={labelClasses}
          onReorder={vi.fn()}
        />
      );
      expect(screen.getByText('annotate.objects.labelsTitle')).toBeInTheDocument();
      expect(screen.getByText('cat')).toBeInTheDocument();
      expect(screen.getByText('dog')).toBeInTheDocument();
      // Only the shape is draggable/orderable; the labels are not rows.
      expect(screen.getAllByTestId('object-drag-handle')).toHaveLength(1);
    });

    it('keeps the object list empty when the sample carries labels only', () => {
      render(<ObjectsPanel annotations={labels} classes={labelClasses} />);
      expect(screen.getByText('annotate.objects.empty')).toBeInTheDocument();
      expect(screen.getByText('cat')).toBeInTheDocument();
    });

    it('hides the group when no label is applied', () => {
      render(<ObjectsPanel annotations={annotations} classes={labelClasses} />);
      expect(
        screen.queryByText('annotate.objects.labelsTitle')
      ).not.toBeInTheDocument();
    });

    it('selects a label from its chip and removes it from the X', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      const onDeleteMany = vi.fn();
      render(
        <ObjectsPanel
          annotations={[...annotations, ...labels]}
          classes={labelClasses}
          onSelectionChange={onSelectionChange}
          onDeleteMany={onDeleteMany}
        />
      );
      await user.click(screen.getByText('cat'));
      expect(onSelectionChange).toHaveBeenCalledWith(['l1']);

      await user.click(screen.getAllByLabelText('annotate.objects.removeLabel')[0]);
      expect(onDeleteMany).toHaveBeenCalledWith(['l1']);
    });

    it('unfolds the selected label properties under the chips', () => {
      render(
        <ObjectsPanel
          annotations={[...annotations, ...labels]}
          classes={labelClasses}
          selectedIds={['l2']}
          renderObjectProperties={a => <span>{`props:${a.id}`}</span>}
        />
      );
      // Only the selected label's properties render, not every label's.
      expect(screen.getByText('props:l2')).toBeInTheDocument();
      expect(screen.queryByText('props:l1')).not.toBeInTheDocument();
    });

    it('keeps a selected label out of the bulk actions', async () => {
      const user = userEvent.setup();
      const onSetHidden = vi.fn();
      const onDeleteMany = vi.fn();
      render(
        <ObjectsPanel
          annotations={[...annotations, ...labels]}
          classes={labelClasses}
          selectedIds={['a1', 'l1']}
          onSetHidden={onSetHidden}
          onDeleteMany={onDeleteMany}
        />
      );
      await user.click(screen.getByLabelText('annotate.objects.hideSelected'));
      expect(onSetHidden).toHaveBeenCalledWith(['a1'], true);

      await user.click(screen.getByLabelText('annotate.objects.deleteSelected'));
      expect(onDeleteMany).toHaveBeenCalledWith(['a1']);
    });
  });
});
