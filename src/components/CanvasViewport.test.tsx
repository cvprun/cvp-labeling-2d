import {render} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-konva', () => ({
  Stage: ({children}: {children: React.ReactNode}) => (
    <div data-testid="konva-stage">{children}</div>
  ),
  Layer: ({children}: {children: React.ReactNode}) => (
    <div data-testid="konva-layer">{children}</div>
  ),
  Rect: () => <div data-testid="konva-rect" />,
  Line: () => <div data-testid="konva-line" />,
  Circle: () => <div data-testid="konva-circle" />,
  Shape: () => <div data-testid="konva-shape" />,
  Ellipse: () => <div data-testid="konva-ellipse" />,
  Image: () => <div data-testid="konva-image" />,
  Transformer: () => <div data-testid="konva-transformer" />,
  Group: ({children}: {children?: React.ReactNode}) => (
    <div data-testid="konva-group">{children}</div>
  ),
  Label: ({children}: {children?: React.ReactNode}) => (
    <div data-testid="konva-label">{children}</div>
  ),
  Tag: () => <div data-testid="konva-tag" />,
  Text: () => <div data-testid="konva-text" />,
}));

import CanvasViewport from '@/components/CanvasViewport';

describe('CanvasViewport', () => {
  it('renders a stage even when props are empty', () => {
    const {getByTestId} = render(<CanvasViewport />);
    expect(getByTestId('konva-stage')).toBeInTheDocument();
  });

  it('renders a rect per rectangle annotation', () => {
    const {getAllByTestId} = render(
      <CanvasViewport
        annotations={[
          {
            id: 'a1',
            serverId: null,
            classId: 'c1',
            geometryType: 'rectangle',
            geometry: {x: 0, y: 0, width: 10, height: 10},
            isLocked: false,
            isHidden: false,
          },
        ]}
      />
    );
    expect(getAllByTestId('konva-rect').length).toBeGreaterThanOrEqual(1);
  });

  const polygonAnnotation = (vertexCount: number) => ({
    id: 'p1',
    serverId: null,
    classId: 'c1',
    geometryType: 'polygon' as const,
    geometry: {
      // A ring of `vertexCount` vertices, all inside the default 800x600 view.
      exterior: Array.from({length: vertexCount}, (_, i) => {
        const angle = (i / vertexCount) * Math.PI * 2;
        return [300 + Math.cos(angle) * 200, 300 + Math.sin(angle) * 200] as [
          number,
          number,
        ];
      }),
    },
    isLocked: false,
    isHidden: false,
  });

  it('renders interactive vertex handles for a small selected polygon', () => {
    const {getAllByTestId} = render(
      <CanvasViewport
        annotations={[polygonAnnotation(8)]}
        selectedIds={['p1']}
        activeTool="select"
      />
    );
    // 8 vertex handles + 8 midpoint handles.
    expect(getAllByTestId('konva-circle').length).toBe(16);
  });

  it('thins handles that would overlap on screen', () => {
    // 2000 vertices around a ~1257px ring means one every 0.6px: drawing a
    // handle per vertex would be an unreadable blob. Only vertices far enough
    // apart on screen get one, so the count follows the ring's screen length
    // rather than its vertex count.
    const {getAllByTestId} = render(
      <CanvasViewport
        annotations={[polygonAnnotation(2000)]}
        selectedIds={['p1']}
        activeTool="select"
      />
    );
    const circles = getAllByTestId('konva-circle').length;
    expect(circles).toBeGreaterThan(0);
    expect(circles).toBeLessThan(300);
  });

  it('drops the midpoint handle on edges too short to fit one', () => {
    // Every edge of this ring is ~0.6px long — far too short to sit a midpoint
    // "insert point" handle between its two vertex handles. With 8 vertices
    // (~157px edges) both handle kinds render, so any circle here beyond the
    // thinned vertex handles would have to be an unwanted midpoint.
    const {getAllByTestId} = render(
      <CanvasViewport
        annotations={[polygonAnnotation(2000)]}
        selectedIds={['p1']}
        activeTool="select"
        scale={0.05}
      />
    );
    expect(getAllByTestId('konva-circle').length).toBeLessThan(20);
  });

  /** A serpentine ring: many vertices, but each ~38px from the last, so none of
   *  them are thinned away. */
  const spreadPolygon = () => ({
    id: 'p1',
    serverId: null,
    classId: 'c1',
    geometryType: 'polygon' as const,
    geometry: {
      exterior: Array.from({length: 600}, (_, i) => {
        const row = Math.floor(i / 20);
        const col = i % 20;
        return [20 + (row % 2 === 0 ? col : 19 - col) * 38, 20 + row * 19] as [
          number,
          number,
        ];
      }),
    },
    isLocked: false,
    isHidden: false,
  });

  it('swaps per-vertex handles for a flat dot pass past the handle cap', () => {
    const {getAllByTestId, queryAllByTestId} = render(
      <CanvasViewport
        annotations={[spreadPolygon()]}
        selectedIds={['p1']}
        activeTool="select"
      />
    );
    // 600 well-separated vertices survive thinning and clear the 400 cap, so
    // interactive handles (two Konva nodes each) would stall the editor; the
    // dense fallback draws them all in a single Shape instead.
    expect(getAllByTestId('konva-shape').length).toBe(1);
    expect(queryAllByTestId('konva-circle').length).toBe(0);
  });
});
