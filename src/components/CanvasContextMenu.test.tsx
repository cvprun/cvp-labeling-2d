import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import CanvasContextMenu, {
  type CanvasContextMenuState,
} from '@/components/CanvasContextMenu';
import type {EditorAnnotation} from '@/store/annotation-editor';
import type {ClassDef} from '@/types/dataset';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

const classes = [
  {id: 'c1', name: 'car', color: '#f00', geometry_type: 'any'},
] as ClassDef[];

const base = {serverId: null, classId: 'c1', isLocked: false, isHidden: false};
const mask = (id: string): EditorAnnotation => ({
  ...base,
  id,
  geometryType: 'bitmap',
  geometry: {origin: [0, 0], width: 1, height: 1, data: ''},
});
const polygon = (id: string): EditorAnnotation => ({
  ...base,
  id,
  geometryType: 'polygon',
  geometry: {exterior: []},
});

const menu: CanvasContextMenuState = {x: 100, y: 100, annotationId: null};

function open(
  annotations: EditorAnnotation[],
  selectedIds: string[],
  at: CanvasContextMenuState = menu
) {
  return render(
    <CanvasContextMenu
      menu={at}
      annotations={annotations}
      classes={classes}
      selectedIds={selectedIds}
      onClose={vi.fn()}
      onMergeMasks={vi.fn()}
      onMaskToPolygon={vi.fn()}
      onPolygonToMask={vi.fn()}
      onCleanupPolygons={vi.fn()}
    />
  );
}

afterEach(() => vi.restoreAllMocks());

describe('CanvasContextMenu conversions', () => {
  it('offers rasterizing whenever a polygon is selected, target or not', () => {
    // An outline-mode polygon has no fill, so a right-click inside it reports no
    // target at all. The action must key off the selection to stay reachable.
    open([polygon('p1')], ['p1']);
    expect(screen.getByText('annotate.contextMenu.polygonToMask')).toBeInTheDocument();
  });

  it('offers contouring when a mask is selected', () => {
    open([mask('m1')], ['m1']);
    expect(screen.getByText('annotate.contextMenu.maskToPolygon')).toBeInTheDocument();
  });

  it('offers merging only once two or more masks are selected', () => {
    const {unmount} = open([mask('m1'), mask('m2')], ['m1']);
    expect(screen.queryByText('annotate.contextMenu.mergeMasks')).toBeNull();
    unmount();
    open([mask('m1'), mask('m2')], ['m1', 'm2']);
    expect(screen.getByText('annotate.contextMenu.mergeMasks')).toBeInTheDocument();
  });

  it('offers vertex cleanup whenever a polygon is selected', () => {
    open([polygon('p1')], ['p1']);
    expect(screen.getByText('annotate.contextMenu.cleanupPoints')).toBeInTheDocument();
  });

  it('hides every conversion when the selection has no convertible geometry', () => {
    open([polygon('p1'), mask('m1')], []);
    expect(screen.queryByText('annotate.contextMenu.polygonToMask')).toBeNull();
    expect(screen.queryByText('annotate.contextMenu.maskToPolygon')).toBeNull();
    expect(screen.queryByText('annotate.contextMenu.cleanupPoints')).toBeNull();
  });
});

describe('CanvasContextMenu placement', () => {
  function stubSize(width: number, height: number) {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width,
      height,
    } as DOMRect);
  }

  it('keeps the menu at the cursor when it fits', () => {
    stubSize(192, 200);
    open([], [], {x: 100, y: 100, annotationId: null});
    const el = screen.getByTestId('canvas-context-menu');
    expect(el.style.left).toBe('100px');
    expect(el.style.top).toBe('100px');
  });

  it('flips the menu back over the cursor near the bottom edge', () => {
    // jsdom's viewport is 1024x768; a 200px menu opened at y=700 would run off.
    stubSize(192, 200);
    open([], [], {x: 100, y: 700, annotationId: null});
    expect(screen.getByTestId('canvas-context-menu').style.top).toBe('500px');
  });

  it('clamps into view when flipping still would not fit', () => {
    // Taller than the space on either side of the cursor: flipping puts it at a
    // negative top, so the clamp has to take over.
    stubSize(192, 700);
    open([], [], {x: 100, y: 600, annotationId: null});
    expect(screen.getByTestId('canvas-context-menu').style.top).toBe('8px');
  });
});

describe('CanvasContextMenu arrange', () => {
  function openWithArrange(
    annotations: EditorAnnotation[],
    selectedIds: string[],
    onArrange = vi.fn()
  ) {
    render(
      <CanvasContextMenu
        menu={menu}
        annotations={annotations}
        classes={classes}
        selectedIds={selectedIds}
        hasSelection={selectedIds.length > 0}
        onClose={vi.fn()}
        onArrange={onArrange}
      />
    );
    return onArrange;
  }

  it('hides arrange when there is nothing to stack against', () => {
    openWithArrange([polygon('p1')], ['p1']);
    expect(screen.queryByText('annotate.arrange.front')).toBeNull();
  });

  it('reports the chosen arrange mode', async () => {
    const user = userEvent.setup();
    const onArrange = openWithArrange([polygon('p1'), polygon('p2')], ['p1']);
    await user.click(screen.getByText('annotate.arrange.forward'));
    expect(onArrange).toHaveBeenCalledWith('forward');
  });

  it('disables arrange while nothing is selected', () => {
    openWithArrange([polygon('p1'), polygon('p2')], []);
    expect(screen.getByText('annotate.arrange.back').closest('button')).toBeDisabled();
  });
});
