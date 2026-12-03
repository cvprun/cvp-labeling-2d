import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import Minimap from '@/components/Minimap';

describe('Minimap', () => {
  it('renders nothing when imageUrl is missing', () => {
    const {container} = render(
      <Minimap
        imageSize={{width: 100, height: 100}}
        stageSize={{width: 50, height: 50}}
        scale={1}
        position={{x: 0, y: 0}}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when imageSize is zero', () => {
    const {container} = render(
      <Minimap
        imageUrl="x"
        imageSize={{width: 0, height: 0}}
        stageSize={{width: 50, height: 50}}
        scale={1}
        position={{x: 0, y: 0}}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders minimap container', () => {
    render(
      <Minimap
        imageUrl="x"
        imageSize={{width: 1000, height: 500}}
        stageSize={{width: 400, height: 300}}
        scale={0.4}
        position={{x: -100, y: -50}}
      />
    );
    expect(screen.getByTestId('minimap')).toBeInTheDocument();
  });

  it('lets the viewport rect go past the top-left edge when panned outside the image', () => {
    render(
      <Minimap
        imageUrl="x"
        imageSize={{width: 1000, height: 500}}
        stageSize={{width: 400, height: 300}}
        scale={0.4}
        // Positive stage position => the image is pushed right/down, so the
        // viewport starts before the image origin (negative image space).
        position={{x: 80, y: 40}}
      />
    );
    const rect = screen.getByTestId('minimap-viewport');
    // mapScale = 180 / 1000 = 0.18; viewX = (-80 / 0.4) * 0.18 = -36.
    // The old code clamped this to 0. (top is -18 too, but jsdom's cssstyle
    // drops negative `top` values, so only `left` is asserted here.)
    expect(rect.style.left).toBe('-36px');
  });

  it('fires onNavigate on pointer down', () => {
    const onNavigate = vi.fn();
    render(
      <Minimap
        imageUrl="x"
        imageSize={{width: 1000, height: 500}}
        stageSize={{width: 400, height: 300}}
        scale={0.4}
        position={{x: 0, y: 0}}
        onNavigate={onNavigate}
      />
    );
    const el = screen.getByTestId('minimap');
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({left: 0, top: 0, width: 180, height: 90, right: 180, bottom: 90}),
    });
    fireEvent.pointerDown(el, {button: 0, clientX: 90, clientY: 45});
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('fires onNavigate continuously while dragging, then stops after pointer up', () => {
    const onNavigate = vi.fn();
    render(
      <Minimap
        imageUrl="x"
        imageSize={{width: 1000, height: 500}}
        stageSize={{width: 400, height: 300}}
        scale={0.4}
        position={{x: 0, y: 0}}
        onNavigate={onNavigate}
      />
    );
    const el = screen.getByTestId('minimap');
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({left: 0, top: 0, width: 180, height: 90, right: 180, bottom: 90}),
    });
    fireEvent.pointerDown(el, {button: 0, clientX: 10, clientY: 10});
    fireEvent.pointerMove(el, {clientX: 50, clientY: 30});
    fireEvent.pointerMove(el, {clientX: 90, clientY: 45});
    expect(onNavigate).toHaveBeenCalledTimes(3);
    fireEvent.pointerUp(el, {clientX: 90, clientY: 45});
    fireEvent.pointerMove(el, {clientX: 120, clientY: 60});
    expect(onNavigate).toHaveBeenCalledTimes(3);
  });

  it('ignores pointer moves without a preceding pointer down', () => {
    const onNavigate = vi.fn();
    render(
      <Minimap
        imageUrl="x"
        imageSize={{width: 1000, height: 500}}
        stageSize={{width: 400, height: 300}}
        scale={0.4}
        position={{x: 0, y: 0}}
        onNavigate={onNavigate}
      />
    );
    fireEvent.pointerMove(screen.getByTestId('minimap'), {clientX: 50, clientY: 30});
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
