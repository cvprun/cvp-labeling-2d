import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key}:${JSON.stringify(opts)}` : key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import TimelinePanel from '@/components/TimelinePanel';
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
    frameIndex: 5,
    trackId: 't1',
  },
  {
    id: 'a2',
    serverId: null,
    classId: 'c1',
    geometryType: 'rectangle',
    geometry: {x: 20, y: 20, width: 10, height: 10},
    isLocked: false,
    isHidden: false,
    frameIndex: 40,
    trackId: 't1',
  },
];

function setup(props: Partial<React.ComponentProps<typeof TimelinePanel>> = {}) {
  const onSeek = vi.fn();
  const onTogglePlay = vi.fn();
  const onSelectObject = vi.fn();
  render(
    <TimelinePanel
      annotations={annotations}
      classes={classes}
      totalFrames={100}
      currentFrame={10}
      fps={30}
      isPlaying={false}
      onSeek={onSeek}
      onTogglePlay={onTogglePlay}
      onSelectObject={onSelectObject}
      {...props}
    />
  );
  return {onSeek, onTogglePlay, onSelectObject};
}

describe('TimelinePanel', () => {
  it('always shows playback controls and frame counter, never a blank panel', () => {
    setup({annotations: []});
    // Controls render even with no objects, so the panel is never empty.
    expect(
      screen.getByRole('button', {name: 'annotate.frameFirst'})
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'annotate.framePlay'})
    ).toBeInTheDocument();
    expect(screen.getByText('annotate.timeline.noObjects')).toBeInTheDocument();
    // Current / max frame readout (totalFrames 100 → max 99).
    expect(screen.getByText('10 / 99')).toBeInTheDocument();
  });

  it('renders an object track labelled by its class', () => {
    setup();
    expect(screen.getByText('person')).toBeInTheDocument();
  });

  it('seeks to first / last frame from the jump buttons', async () => {
    const user = userEvent.setup();
    const {onSeek} = setup();
    await user.click(screen.getByRole('button', {name: 'annotate.frameFirst'}));
    expect(onSeek).toHaveBeenCalledWith(0);
    await user.click(screen.getByRole('button', {name: 'annotate.frameLast'}));
    expect(onSeek).toHaveBeenCalledWith(99);
  });

  it('selects the object and seeks when a keyframe marker is clicked', async () => {
    const user = userEvent.setup();
    const {onSeek, onSelectObject} = setup();
    await user.click(screen.getByRole('button', {name: 'person · 40'}));
    expect(onSelectObject).toHaveBeenCalledWith('a2');
    expect(onSeek).toHaveBeenCalledWith(40);
  });

  it('toggles playback', async () => {
    const user = userEvent.setup();
    const {onTogglePlay} = setup();
    await user.click(screen.getByRole('button', {name: 'annotate.framePlay'}));
    expect(onTogglePlay).toHaveBeenCalled();
  });

  it('zooms the lane area in with the mouse wheel and resets via the badge', async () => {
    const user = userEvent.setup();
    setup();
    const lane = screen.getByTestId('timeline-lane');
    const content = screen.getByTestId('timeline-lane-content');
    expect(content).toHaveStyle({width: '100%'});

    // Wheel up (negative deltaY) zooms in → content grows past the viewport.
    fireEvent.wheel(lane, {deltaY: -300});
    const zoomed = parseFloat(content.style.width);
    expect(zoomed).toBeGreaterThan(100);

    // Further wheel up keeps zooming.
    fireEvent.wheel(lane, {deltaY: -300});
    expect(parseFloat(content.style.width)).toBeGreaterThan(zoomed);

    // The reset badge appears while zoomed and restores the fit-to-panel view.
    await user.click(screen.getByRole('button', {name: /×$/, hidden: true}));
    expect(content).toHaveStyle({width: '100%'});
  });

  it('never zooms out past the fit-to-panel width', () => {
    setup();
    const lane = screen.getByTestId('timeline-lane');
    const content = screen.getByTestId('timeline-lane-content');
    fireEvent.wheel(lane, {deltaY: 300});
    expect(content).toHaveStyle({width: '100%'});
  });

  it('pans instead of zooming when shift is held', () => {
    setup();
    const lane = screen.getByTestId('timeline-lane');
    const content = screen.getByTestId('timeline-lane-content');
    fireEvent.wheel(lane, {deltaY: 300, shiftKey: true});
    expect(content).toHaveStyle({width: '100%'});
  });
});
