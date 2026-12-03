import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

import PolygonCleanupPanel from '@/components/PolygonCleanupPanel';

function renderPanel(
  props: Partial<React.ComponentProps<typeof PolygonCleanupPanel>> = {}
) {
  return render(
    <PolygonCleanupPanel
      mode="simplify"
      onModeChange={() => {}}
      tolerance={1.5}
      onToleranceChange={() => {}}
      angleSnap="off"
      onAngleSnapChange={() => {}}
      stats={{before: 342, after: 8, fellBack: false}}
      targetCount={1}
      onApply={() => {}}
      onClose={() => {}}
      {...props}
    />
  );
}

describe('PolygonCleanupPanel', () => {
  it('explains the mode that is actually selected', () => {
    // The two passes do visibly different things, and the Radix trigger alone
    // does not say which is which.
    const {unmount} = renderPanel();
    expect(screen.getByText('annotate.cleanup.modeSimplifyHint')).toBeInTheDocument();
    expect(screen.queryByText('annotate.cleanup.modeRegularizeHint')).toBeNull();
    unmount();
    renderPanel({mode: 'regularize'});
    expect(screen.getByText('annotate.cleanup.modeRegularizeHint')).toBeInTheDocument();
  });

  it('offers angle snapping only while straightening', () => {
    // Simplification has no edge directions to snap, so the control would be
    // dead weight there.
    const {unmount} = renderPanel();
    expect(screen.queryByText('annotate.cleanup.angleSnap')).toBeNull();
    unmount();
    renderPanel({mode: 'regularize'});
    expect(screen.getByText('annotate.cleanup.angleSnap')).toBeInTheDocument();
  });

  it('reports the vertex count only once there is a result', () => {
    const {unmount} = renderPanel({stats: null});
    expect(screen.queryByText('annotate.cleanup.vertexCount')).toBeNull();
    unmount();
    renderPanel();
    expect(screen.getByText('annotate.cleanup.vertexCount')).toBeInTheDocument();
  });

  it('says when a shape was left alone rather than silently skipping it', () => {
    const {unmount} = renderPanel();
    expect(screen.queryByText('annotate.cleanup.fellBack')).toBeNull();
    unmount();
    renderPanel({stats: {before: 10, after: 10, fellBack: true}});
    expect(screen.getByText('annotate.cleanup.fellBack')).toBeInTheDocument();
  });

  it('warns before a run that would break keyframe interpolation', () => {
    const {unmount} = renderPanel();
    expect(screen.queryByText('annotate.cleanup.trackWarning')).toBeNull();
    unmount();
    renderPanel({hasTrackTargets: true});
    expect(screen.getByText('annotate.cleanup.trackWarning')).toBeInTheDocument();
  });

  it('blocks applying when the selection no longer has a target', () => {
    renderPanel({targetCount: 0});
    expect(screen.getByRole('button', {name: 'annotate.cleanup.apply'})).toBeDisabled();
  });

  it('applies the current parameters on click', () => {
    const onApply = vi.fn();
    renderPanel({onApply});
    fireEvent.click(screen.getByRole('button', {name: 'annotate.cleanup.apply'}));
    expect(onApply).toHaveBeenCalledOnce();
  });

  it('closes from the header button', () => {
    const onClose = vi.fn();
    renderPanel({onClose});
    fireEvent.click(screen.getByRole('button', {name: 'annotate.cleanup.close'}));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
