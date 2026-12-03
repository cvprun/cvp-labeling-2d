import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import ObjectProperties from '@/components/ObjectProperties';
import type {EditorAnnotation} from '@/store/annotation-editor';
import type {ClassDef} from '@/types/dataset';

const rectAnn: EditorAnnotation = {
  id: 'a1',
  serverId: null,
  classId: 'c1',
  geometryType: 'rectangle',
  geometry: {x: 10, y: 20, width: 30, height: 40, rotation: 0},
  isLocked: false,
  isHidden: false,
};

const polyAnn: EditorAnnotation = {
  id: 'a2',
  serverId: null,
  classId: 'c1',
  geometryType: 'polygon',
  geometry: {
    exterior: [
      [0, 0],
      [10, 0],
      [10, 10],
    ],
  },
  isLocked: false,
  isHidden: false,
};

describe('ObjectProperties', () => {
  it('renders rectangle x/y/w/h fields', () => {
    render(<ObjectProperties annotation={rectAnn} annotations={[rectAnn]} />);
    expect(screen.getByDisplayValue('10')).toBeInTheDocument();
    expect(screen.getByDisplayValue('20')).toBeInTheDocument();
    expect(screen.getByDisplayValue('30')).toBeInTheDocument();
    expect(screen.getByDisplayValue('40')).toBeInTheDocument();
  });

  it('fires onUpdateRectangle when a field is edited', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    render(
      <ObjectProperties
        annotation={rectAnn}
        annotations={[rectAnn]}
        onUpdateRectangle={onUpdate}
      />
    );
    const xField = screen.getByDisplayValue('10');
    await user.type(xField, '5');
    expect(onUpdate).toHaveBeenCalled();
    const firstCall = onUpdate.mock.calls[0];
    expect(firstCall[0]).toBe('a1');
    expect(firstCall[1]).toMatchObject({y: 20, width: 30, height: 40});
  });

  it('disables inputs when annotation is locked', () => {
    const locked: EditorAnnotation = {...rectAnn, isLocked: true};
    render(<ObjectProperties annotation={locked} annotations={[locked]} />);
    const inputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    expect(inputs.length).toBeGreaterThan(0);
    inputs.forEach(input => expect(input).toBeDisabled());
  });

  it('renders an editable point list for polygons', () => {
    render(<ObjectProperties annotation={polyAnn} annotations={[polyAnn]} />);
    expect(screen.getByText('annotate.properties.points')).toBeInTheDocument();
    // 3 exterior vertices → 3 X/Y input pairs (6 spinbuttons).
    const inputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    expect(inputs).toHaveLength(6);
  });

  it('windows the point list so dense polygons mount a bounded number of inputs', () => {
    const dense: EditorAnnotation = {
      ...polyAnn,
      geometry: {
        exterior: Array.from({length: 1000}, (_, i) => [i, i * 2] as [number, number]),
      },
    };
    render(<ObjectProperties annotation={dense} annotations={[dense]} />);
    // Only the rows around the scroll viewport render — far fewer than the
    // 2000 inputs a full list would mount (which froze polygon selection).
    const inputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    expect(inputs.length).toBeLessThanOrEqual(40);
    // The vertex count still reads from the header badge.
    expect(screen.getByText('1000')).toBeInTheDocument();
  });

  it('fires onUpdatePolygon when a vertex coordinate is edited', async () => {
    const user = userEvent.setup();
    const onUpdatePolygon = vi.fn();
    render(
      <ObjectProperties
        annotation={polyAnn}
        annotations={[polyAnn]}
        onUpdatePolygon={onUpdatePolygon}
      />
    );
    const inputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    await user.type(inputs[0], '5');
    expect(onUpdatePolygon).toHaveBeenCalled();
    expect(onUpdatePolygon.mock.calls[0][0]).toBe('a2');
  });

  it('renders the tags section slot when provided', () => {
    render(
      <ObjectProperties
        annotation={rectAnn}
        annotations={[rectAnn]}
        tagsSection={<div data-testid="tags-slot" />}
      />
    );
    expect(screen.getByTestId('tags-slot')).toBeInTheDocument();
  });

  it('offers the Add Keyframe control for any shape in video mode', async () => {
    const user = userEvent.setup();
    const onAddKeyframe = vi.fn();
    // A polygon — not a rectangle — selected on a different frame than the
    // playhead must still be able to gain a keyframe at the current frame.
    const tracked: EditorAnnotation = {...polyAnn, frameIndex: 5, trackId: 't1'};
    render(
      <ObjectProperties
        annotation={tracked}
        annotations={[tracked]}
        isVideo
        currentFrame={12}
        onAddKeyframe={onAddKeyframe}
      />
    );
    const btn = screen.getByRole('button', {name: /annotate\.addKeyframe/});
    expect(btn).toBeEnabled();
    await user.click(btn);
    expect(onAddKeyframe).toHaveBeenCalledWith('a2');
  });

  it('shows Remove Keyframe only on the object’s own keyframe', async () => {
    const user = userEvent.setup();
    const onRemoveKeyframe = vi.fn();
    const tracked: EditorAnnotation = {...rectAnn, frameIndex: 12, trackId: 't1'};
    render(
      <ObjectProperties
        annotation={tracked}
        annotations={[tracked]}
        isVideo
        currentFrame={12}
        onAddKeyframe={vi.fn()}
        onRemoveKeyframe={onRemoveKeyframe}
      />
    );
    // On its own keyframe, Add is disabled and Remove is offered.
    const add = screen.getByRole('button', {name: /annotate\.addKeyframe/});
    expect(add).toBeDisabled();
    const remove = screen.getByRole('button', {
      name: 'annotate.timeline.removeKeyframe',
    });
    await user.click(remove);
    expect(onRemoveKeyframe).toHaveBeenCalledWith('a1');
  });

  describe('classification labels', () => {
    const labelAnn: EditorAnnotation = {
      id: 'l1',
      serverId: null,
      classId: 'lc1',
      geometryType: 'classification',
      geometry: {},
      isLocked: false,
      isHidden: false,
      frameIndex: null,
      trackId: null,
    };
    const labelClass: ClassDef = {
      id: 'lc1',
      dataset_id: 'p1',
      name: 'cat',
      color: '#22c55e',
      geometry_type: 'classification',
      hotkey: null,
      settings: {},
      sort_order: 0,
      created_at: '',
      updated_at: '',
    };

    it('shows the class read-only with no geometry editor', () => {
      render(
        <ObjectProperties
          annotation={labelAnn}
          annotations={[labelAnn]}
          classes={[labelClass]}
          onChangeClass={vi.fn()}
        />
      );
      expect(screen.getByText('cat')).toBeInTheDocument();
      expect(
        screen.getByText('annotate.properties.sampleLabelHint')
      ).toBeInTheDocument();
      // No class picker and no numeric geometry fields.
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    });

    it('omits the object tags section', () => {
      render(
        <ObjectProperties
          annotation={labelAnn}
          annotations={[labelAnn]}
          classes={[labelClass]}
          tagsSection={<span>tags-here</span>}
        />
      );
      expect(screen.queryByText('tags-here')).not.toBeInTheDocument();
    });

    it('omits the video keyframe controls', () => {
      render(
        <ObjectProperties
          annotation={labelAnn}
          annotations={[labelAnn]}
          classes={[labelClass]}
          isVideo
          currentFrame={3}
          onAddKeyframe={vi.fn()}
          onRemoveKeyframe={vi.fn()}
        />
      );
      expect(
        screen.queryByRole('button', {name: /annotate.timeline.removeKeyframe/})
      ).not.toBeInTheDocument();
    });
  });
});
