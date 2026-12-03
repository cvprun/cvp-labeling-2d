import {act, render} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import CanvasViewport from '@/components/CanvasViewport';
import {
  bitmapToTightGeometry,
  createBitmap,
  decodeRLE,
  encodeRLE,
  paintStroke,
  type Bitmap,
  type PixelRect,
} from '@/lib/bitmap';

import type {EditorAnnotation} from '@/store/annotation-editor';
import type {BitmapGeometry, ClassDef} from '@/types/dataset';
import type {ComponentProps, ReactNode, Ref} from 'react';

// 브러시 · 지우개 획의 회귀 테스트. Konva 는 jsdom 에서 그리지 못하므로 react-konva 를 대역으로 바꾸고,
// Stage 가 받은 마우스 핸들러를 직접 부른다. 미리보기 캔버스의 픽셀은 `putImageData` 를 기록하는
// 2D 컨텍스트 대역으로 읽는다. 미리보기를 한 번에 다시 만들든 바뀐 부분만 덮어쓰든, 화면에 보이는
// 픽셀과 넘기는 마스크가 같아야 한다는 것만 본다.

type StageHandler = (event: unknown) => void;

const konva = vi.hoisted(() => ({
  stage: null as Record<string, StageHandler | undefined> | null,
  stageRenders: 0,
  images: new WeakMap<Element, unknown>(),
  batchDraw: vi.fn(),
}));

vi.mock('react-konva', async () => {
  const {useImperativeHandle} = await import('react');
  const container = (testId: string) =>
    function KonvaContainer({children}: {children?: ReactNode}) {
      return <div data-testid={testId}>{children}</div>;
    };
  const leaf = (testId: string) =>
    function KonvaLeaf() {
      return <div data-testid={testId} />;
    };
  return {
    Stage: (props: Record<string, unknown> & {children?: ReactNode}) => {
      konva.stage = props as Record<string, StageHandler | undefined>;
      konva.stageRenders++;
      return <div data-testid="konva-stage">{props.children}</div>;
    },
    Layer: ({children, ref}: {children?: ReactNode; ref?: Ref<unknown>}) => {
      useImperativeHandle(ref, () => ({batchDraw: konva.batchDraw}), []);
      return <div data-testid="konva-layer">{children}</div>;
    },
    Image: ({image}: {image?: unknown}) => (
      <div
        data-testid="konva-image"
        ref={node => {
          if (node) {
            konva.images.set(node, image);
          }
        }}
      />
    ),
    Group: container('konva-group'),
    Label: container('konva-label'),
    Rect: leaf('konva-rect'),
    Line: leaf('konva-line'),
    Circle: leaf('konva-circle'),
    Shape: leaf('konva-shape'),
    Ellipse: leaf('konva-ellipse'),
    Transformer: leaf('konva-transformer'),
    Tag: leaf('konva-tag'),
    Text: leaf('konva-text'),
  };
});

const IMAGE = {width: 64, height: 48};

function classDef(id: string, color: string): ClassDef {
  return {
    id,
    dataset_id: 'd1',
    name: id,
    color,
    geometry_type: 'bitmap',
    hotkey: null,
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
  };
}

const RED: [number, number, number] = [0xef, 0x44, 0x44];
const BLUE: [number, number, number] = [0x3b, 0x82, 0xf6];
const CLASSES = [classDef('c1', '#ef4444'), classDef('c2', '#3b82f6')];

/** `left`..`right` · `top`..`bottom` 을 채운 마스크 주석. 좌표는 이미지 픽셀이다. */
function maskAnnotation(
  id: string,
  classId: string,
  origin: [number, number],
  width: number,
  height: number
): EditorAnnotation {
  const filled = createBitmap(width, height);
  filled.data.fill(1);
  return {
    id,
    serverId: null,
    classId,
    geometryType: 'bitmap',
    geometry: {origin, width, height, data: encodeRLE(filled)},
    isLocked: false,
    isHidden: false,
  };
}

/** 주석의 마스크를 이미지 크기 프레임에 올린다. 프레임 밖은 잘린다. */
function placeMask(annotation: EditorAnnotation): Bitmap {
  const geometry = annotation.geometry as BitmapGeometry;
  const decoded = decodeRLE(geometry.data, geometry.width, geometry.height);
  const full = createBitmap(IMAGE.width, IMAGE.height);
  for (let y = 0; y < decoded.height; y++) {
    for (let x = 0; x < decoded.width; x++) {
      const gx = geometry.origin[0] + x;
      const gy = geometry.origin[1] + y;
      const inside = gx >= 0 && gy >= 0 && gx < full.width && gy < full.height;
      if (inside && decoded.data[y * decoded.width + x]) {
        full.data[gy * full.width + gx] = 1;
      }
    }
  }
  return full;
}

/** 마스크를 `color` 로 칠한 미리보기의 RGBA. 마스크 밖은 투명하다. */
function expectedPixels(mask: Bitmap, color: [number, number, number]): number[] {
  const out = new Array<number>(mask.data.length * 4).fill(0);
  for (let i = 0; i < mask.data.length; i++) {
    if (mask.data[i]) {
      out[i * 4] = color[0];
      out[i * 4 + 1] = color[1];
      out[i * 4 + 2] = color[2];
      out[i * 4 + 3] = 180;
    }
  }
  return out;
}

// 캔버스마다 `putImageData` 로 들어온 픽셀을 모으고, 어느 사각형을 칠했는지 순서대로 적는다.
const pixels = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
const puts: Array<PixelRect & {canvas: HTMLCanvasElement}> = [];

function recordingContext(canvas: HTMLCanvasElement) {
  return {
    putImageData(image: ImageData, dx: number, dy: number) {
      puts.push({canvas, x: dx, y: dy, width: image.width, height: image.height});
      let buffer = pixels.get(canvas);
      if (!buffer) {
        buffer = new Uint8ClampedArray(canvas.width * canvas.height * 4);
        pixels.set(canvas, buffer);
      }
      for (let row = 0; row < image.height; row++) {
        for (let col = 0; col < image.width; col++) {
          const x = dx + col;
          const y = dy + row;
          if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) {
            continue;
          }
          const from = (row * image.width + col) * 4;
          buffer.set(image.data.subarray(from, from + 4), (y * canvas.width + x) * 4);
        }
      }
    },
  };
}

/** 지금 화면에 있는 획 미리보기 캔버스. 이미지 크기와 같은 캔버스는 미리보기뿐이다. */
function previewCanvas(): HTMLCanvasElement | null {
  for (const node of document.querySelectorAll('[data-testid="konva-image"]')) {
    const image = konva.images.get(node);
    if (
      image instanceof HTMLCanvasElement &&
      image.width === IMAGE.width &&
      image.height === IMAGE.height
    ) {
      return image;
    }
  }
  return null;
}

/** `canvas` 에 칠한 사각형들. 기록을 비우고 돌려준다. */
function takePuts(canvas: HTMLCanvasElement | null): PixelRect[] {
  const taken = puts
    .filter(put => put.canvas === canvas)
    .map(({x, y, width, height}) => ({x, y, width, height}));
  puts.length = 0;
  return taken;
}

function previewPixels(): number[] | null {
  const canvas = previewCanvas();
  if (!canvas) {
    return null;
  }
  const buffer = pixels.get(canvas);
  return buffer
    ? Array.from(buffer)
    : new Array<number>(IMAGE.width * IMAGE.height * 4).fill(0);
}

const frames = new Map<number, FrameRequestCallback>();
let nextFrameId = 1;

function flushFrames() {
  const pending = [...frames.values()];
  frames.clear();
  for (const callback of pending) {
    callback(0);
  }
}

interface View {
  scale: number;
  position: {x: number; y: number};
}

const IDENTITY: View = {scale: 1, position: {x: 0, y: 0}};

/** 이미지 좌표 `(x, y)` 에 포인터가 있는 Konva 마우스 이벤트. */
function pointerEvent(x: number, y: number, view: View) {
  const stage = {
    getPointerPosition: () => ({
      x: x * view.scale + view.position.x,
      y: y * view.scale + view.position.y,
    }),
  };
  return {
    evt: {
      button: 0,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      preventDefault: () => {},
    },
    target: {getStage: () => stage},
  };
}

// 미리보기는 다음 프레임에 갱신되어도 된다. 핸들러를 부른 뒤 프레임을 한 번 넘기고 본다.
function fire(name: string, x: number, y: number, view: View = IDENTITY) {
  act(() => {
    konva.stage?.[name]?.(pointerEvent(x, y, view));
    flushFrames();
  });
}

const press = (x: number, y: number, view?: View) => fire('onMouseDown', x, y, view);
const drag = (x: number, y: number, view?: View) => fire('onMouseMove', x, y, view);
const release = (x: number, y: number, view?: View) => fire('onMouseUp', x, y, view);

type ViewportProps = ComponentProps<typeof CanvasViewport>;

function renderViewport(props: ViewportProps = {}) {
  const onAddBitmap = vi.fn();
  const onUpdateBitmap = vi.fn();
  const base: ViewportProps = {
    imageSize: IMAGE,
    classes: CLASSES,
    activeTool: 'brush',
    activeClassId: 'c1',
    brushSize: 6,
    onAddBitmap,
    onUpdateBitmap,
  };
  const view = render(<CanvasViewport {...base} {...props} />);
  const rerender = (next: ViewportProps) =>
    view.rerender(<CanvasViewport {...base} {...props} {...next} />);
  return {onAddBitmap, onUpdateBitmap, rerender};
}

describe('CanvasViewport 브러시 획', () => {
  beforeEach(() => {
    konva.stage = null;
    konva.stageRenders = 0;
    konva.batchDraw.mockClear();
    puts.length = 0;
    frames.clear();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(nextFrameId, callback);
      return nextFrameId++;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      frames.delete(id);
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      type: string
    ) {
      return type === '2d' ? recordingContext(this) : null;
    } as unknown as HTMLCanvasElement['getContext']);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('브러시로 그으면 미리보기가 획과 같은 픽셀을 보이고, 놓으면 새 마스크로 넘긴다', () => {
    const {onAddBitmap, onUpdateBitmap} = renderViewport();
    const mask = createBitmap(IMAGE.width, IMAGE.height);
    expect(previewCanvas()).toBeNull();

    press(10, 10);
    paintStroke(mask, 10, 10, 10, 10, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    drag(30, 14);
    paintStroke(mask, 10, 10, 30, 14, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    drag(40.5, 30.25);
    paintStroke(mask, 30, 14, 40.5, 30.25, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(40.5, 30.25);
    expect(previewCanvas()).toBeNull();
    expect(onAddBitmap).toHaveBeenCalledTimes(1);
    expect(onAddBitmap).toHaveBeenCalledWith(bitmapToTightGeometry(mask), 'c1');
    expect(onUpdateBitmap).not.toHaveBeenCalled();
    // 미리보기를 고치기 전의 구현이 넘기던 값이다. 칠하는 방식이 바뀌면 여기서 드러난다.
    expect(onAddBitmap.mock.calls[0][0]).toEqual({
      origin: [7, 7],
      width: 36,
      height: 26,
      data: 'AQUeCxkQFBUPGQwZDxUUERgNHAgeBx0HHgceBx0HHgceBx0HHgceBx0HHgcdBx4GHwUgAwE=',
    });
  });

  it('확대 · 이동한 화면에서도 이미지 좌표로 칠한다', () => {
    const view: View = {scale: 2, position: {x: 10, y: -6}};
    const {onAddBitmap} = renderViewport({scale: view.scale, position: view.position});
    const mask = createBitmap(IMAGE.width, IMAGE.height);

    press(10, 10, view);
    drag(30, 14, view);
    paintStroke(mask, 10, 10, 10, 10, 3);
    paintStroke(mask, 10, 10, 30, 14, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(30, 14, view);
    expect(onAddBitmap).toHaveBeenCalledWith(bitmapToTightGeometry(mask), 'c1');
  });

  it('프레임 밖으로 나간 획은 프레임 안쪽만 칠한다', () => {
    const {onAddBitmap} = renderViewport({brushSize: 9});
    const mask = createBitmap(IMAGE.width, IMAGE.height);

    press(2, 2);
    paintStroke(mask, 2, 2, 2, 2, 4.5);
    drag(-20, -15);
    paintStroke(mask, 2, 2, -20, -15, 4.5);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    // 프레임 밖에서 밖으로 움직인 구간은 아무것도 칠하지 않는다.
    drag(-40, 60);
    paintStroke(mask, -20, -15, -40, 60, 4.5);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    drag(70, 55);
    paintStroke(mask, -40, 60, 70, 55, 4.5);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(70, 55);
    expect(onAddBitmap).toHaveBeenCalledWith(bitmapToTightGeometry(mask), 'c1');
  });

  it('선택한 마스크에 덧칠하면 기존 마스크와 획을 합쳐 그 주석을 고친다', () => {
    const target = maskAnnotation('m1', 'c2', [20, 10], 12, 8);
    const {onAddBitmap, onUpdateBitmap} = renderViewport({
      annotations: [target],
      selectedIds: ['m1'],
    });
    const mask = placeMask(target);

    // 미리보기는 고치는 주석의 클래스가 아니라 활성 클래스의 색으로 칠한다.
    press(40, 30);
    paintStroke(mask, 40, 30, 40, 30, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    drag(28, 16);
    paintStroke(mask, 40, 30, 28, 16, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(28, 16);
    expect(previewCanvas()).toBeNull();
    expect(onUpdateBitmap).toHaveBeenCalledTimes(1);
    expect(onUpdateBitmap).toHaveBeenCalledWith('m1', bitmapToTightGeometry(mask));
    expect(onAddBitmap).not.toHaveBeenCalled();
  });

  it('지우개는 커서 아래 마스크를 골라 지운 곳을 뺀 마스크로 고친다', () => {
    const first = maskAnnotation('m1', 'c1', [4, 4], 10, 10);
    const second = maskAnnotation('m2', 'c2', [30, 20], 16, 12);
    const {onUpdateBitmap} = renderViewport({
      annotations: [first, second],
      activeTool: 'eraser',
    });
    const mask = placeMask(second);

    press(34, 24);
    paintStroke(mask, 34, 24, 34, 24, 3, true);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    drag(44, 28);
    paintStroke(mask, 34, 24, 44, 28, 3, true);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(44, 28);
    expect(onUpdateBitmap).toHaveBeenCalledTimes(1);
    expect(onUpdateBitmap).toHaveBeenCalledWith('m2', bitmapToTightGeometry(mask));
  });

  it('지우개를 마스크 밖에서 누르면 활성 클래스의 마스크를 통째로 미리 보인다', () => {
    const other = maskAnnotation('m1', 'c2', [4, 4], 10, 10);
    const active = maskAnnotation('m2', 'c1', [40, 30], 14, 10);
    const {onUpdateBitmap} = renderViewport({
      annotations: [other, active],
      activeTool: 'eraser',
    });
    const mask = placeMask(active);

    // 누른 곳에는 지울 것이 없다. 멀리 떨어진 마스크가 그대로 보여야 한다.
    press(24, 6);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    drag(46, 34);
    paintStroke(mask, 24, 6, 46, 34, 3, true);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(46, 34);
    expect(onUpdateBitmap).toHaveBeenCalledWith('m2', bitmapToTightGeometry(mask));
  });

  it('지우개로 마스크를 모두 지우면 아무것도 넘기지 않는다', () => {
    const target = maskAnnotation('m1', 'c1', [20, 20], 4, 4);
    const {onAddBitmap, onUpdateBitmap} = renderViewport({
      annotations: [target],
      activeTool: 'eraser',
      brushSize: 40,
    });

    press(22, 22);
    expect(previewPixels()).toEqual(
      expectedPixels(createBitmap(IMAGE.width, IMAGE.height), RED)
    );

    release(22, 22);
    expect(previewCanvas()).toBeNull();
    expect(onAddBitmap).not.toHaveBeenCalled();
    expect(onUpdateBitmap).not.toHaveBeenCalled();
  });

  it('프레임에 걸친 마스크는 프레임 안쪽만 고친다', () => {
    const target = maskAnnotation('m1', 'c1', [-5, -3], 12, 9);
    const far = maskAnnotation('m2', 'c2', [58, 44], 10, 8);
    const {onUpdateBitmap, rerender} = renderViewport({
      annotations: [target, far],
      selectedIds: ['m1'],
    });
    const mask = placeMask(target);

    press(20, 20);
    paintStroke(mask, 20, 20, 20, 20, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));
    release(20, 20);
    expect(onUpdateBitmap).toHaveBeenLastCalledWith('m1', bitmapToTightGeometry(mask));

    // 오른쪽 아래로 넘친 마스크도 같다.
    rerender({selectedIds: ['m2']});
    const farMask = placeMask(far);
    press(30, 30);
    paintStroke(farMask, 30, 30, 30, 30, 3);
    expect(previewPixels()).toEqual(expectedPixels(farMask, RED));
    release(30, 30);
    expect(onUpdateBitmap).toHaveBeenLastCalledWith(
      'm2',
      bitmapToTightGeometry(farMask)
    );
  });

  it('클래스도 고칠 마스크도 없으면 획을 시작하지 않는다', () => {
    const {onAddBitmap, onUpdateBitmap} = renderViewport({activeClassId: null});

    press(10, 10);
    drag(30, 14);
    expect(previewCanvas()).toBeNull();

    release(30, 14);
    expect(onAddBitmap).not.toHaveBeenCalled();
    expect(onUpdateBitmap).not.toHaveBeenCalled();
  });

  it('획 도중에 활성 클래스가 바뀌면 미리보기 전체가 새 색으로 바뀐다', () => {
    const {onAddBitmap, rerender} = renderViewport();
    const mask = createBitmap(IMAGE.width, IMAGE.height);

    press(10, 10);
    drag(30, 14);
    paintStroke(mask, 10, 10, 10, 10, 3);
    paintStroke(mask, 10, 10, 30, 14, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    rerender({activeClassId: 'c2'});
    drag(32, 30);
    paintStroke(mask, 30, 14, 32, 30, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, BLUE));

    release(32, 30);
    expect(onAddBitmap).toHaveBeenCalledWith(bitmapToTightGeometry(mask), 'c2');
  });

  it('누른 뒤 렌더가 끼어들기 전에 온 이동도 미리보기에 반영한다', () => {
    const {onAddBitmap} = renderViewport();
    const mask = createBitmap(IMAGE.width, IMAGE.height);

    // 두 핸들러를 같은 렌더의 것으로 잇달아 부른다. 누를 때의 상태 갱신이 아직 반영되지 않았다.
    act(() => {
      const stage = konva.stage;
      stage?.onMouseDown?.(pointerEvent(10, 10, IDENTITY));
      stage?.onMouseMove?.(pointerEvent(30, 14, IDENTITY));
      flushFrames();
    });
    paintStroke(mask, 10, 10, 10, 10, 3);
    paintStroke(mask, 10, 10, 30, 14, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(30, 14);
    expect(onAddBitmap).toHaveBeenCalledWith(bitmapToTightGeometry(mask), 'c1');
  });

  it('다음 획은 앞 획의 흔적 없이 빈 미리보기에서 시작한다', () => {
    const {onAddBitmap} = renderViewport();

    press(10, 10);
    drag(30, 14);
    release(30, 14);
    expect(onAddBitmap).toHaveBeenCalledTimes(1);

    const mask = createBitmap(IMAGE.width, IMAGE.height);
    press(50, 40);
    paintStroke(mask, 50, 40, 50, 40, 3);
    expect(previewPixels()).toEqual(expectedPixels(mask, RED));

    release(50, 40);
    expect(onAddBitmap).toHaveBeenCalledTimes(2);
    expect(onAddBitmap).toHaveBeenLastCalledWith(bitmapToTightGeometry(mask), 'c1');
  });

  // 아래는 미리보기를 싸게 유지하는 방식 자체를 지킨다. 큰 이미지에서 브러시가 끊기던 까닭이
  // 프레임마다 이미지 전체를 다시 칠하고 컴포넌트를 다시 그리던 것이었다.

  it('긋는 동안 미리보기 캔버스 하나를 다시 쓰고 컴포넌트를 다시 그리지 않는다', () => {
    renderViewport();

    press(10, 10);
    const canvas = previewCanvas();
    expect(canvas).not.toBeNull();
    const renders = konva.stageRenders;
    konva.batchDraw.mockClear();

    drag(30, 14);
    expect(konva.batchDraw).toHaveBeenCalledTimes(1);
    drag(40, 30);
    drag(12, 40);
    expect(konva.batchDraw).toHaveBeenCalledTimes(3);
    expect(previewCanvas()).toBe(canvas);
    expect(konva.stageRenders).toBe(renders);
  });

  it('이동할 때는 획이 지나간 사각형만 다시 칠한다', () => {
    renderViewport();
    const mask = createBitmap(IMAGE.width, IMAGE.height);

    press(10, 10);
    const canvas = previewCanvas();
    expect(takePuts(canvas)).toEqual([paintStroke(mask, 10, 10, 10, 10, 3)]);

    drag(30, 14);
    expect(takePuts(canvas)).toEqual([paintStroke(mask, 10, 10, 30, 14, 3)]);

    drag(31, 15);
    const small = paintStroke(mask, 30, 14, 31, 15, 3);
    expect(takePuts(canvas)).toEqual([small]);
    expect(small).toEqual({x: 27, y: 11, width: 8, height: 8});

    // 프레임 밖에서만 움직이면 칠할 것이 없다.
    drag(-30, -30);
    takePuts(canvas);
    drag(-40, -20);
    expect(takePuts(canvas)).toEqual([]);
  });

  it('마스크를 고칠 때는 처음에 그 마스크와 누른 자리만 칠한다', () => {
    const target = maskAnnotation('m1', 'c1', [40, 30], 14, 10);
    renderViewport({annotations: [target], activeTool: 'eraser'});
    const mask = placeMask(target);

    press(10, 10);
    expect(takePuts(previewCanvas())).toEqual([
      {x: 40, y: 30, width: 14, height: 10},
      paintStroke(mask, 10, 10, 10, 10, 3, true),
    ]);
  });
});
