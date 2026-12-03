import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';

import {useResizableSidebar} from '@/lib/useResizableSidebar';

const OPTIONS = {
  storageKey: 'test.sidebarWidth',
  min: 220,
  max: 640,
  defaultWidth: 288,
};

function pointer(type: string, clientX: number) {
  // jsdom 에는 PointerEvent 생성자가 없을 수 있다. 처리기가 읽는 것은 clientX 뿐이다.
  window.dispatchEvent(new MouseEvent(type, {clientX}));
}

describe('useResizableSidebar', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('저장된 폭이 없으면 기본 폭으로 시작한다', () => {
    const {result} = renderHook(() => useResizableSidebar(OPTIONS));

    expect(result.current.width).toBe(288);
  });

  it('저장된 폭이 범위 안이면 그 폭으로 시작한다', () => {
    localStorage.setItem(OPTIONS.storageKey, '400');

    const {result} = renderHook(() => useResizableSidebar(OPTIONS));

    expect(result.current.width).toBe(400);
  });

  // 상한·하한을 바꾼 뒤에 남은 옛 값이 사이드바를 화면 밖으로 밀어내면 안 된다.
  it('저장된 폭이 범위를 벗어나면 기본 폭으로 시작한다', () => {
    localStorage.setItem(OPTIONS.storageKey, '5000');

    const {result} = renderHook(() => useResizableSidebar(OPTIONS));

    expect(result.current.width).toBe(288);
  });

  it('왼쪽으로 끌면 넓어지고 손을 뗄 때 저장한다', () => {
    const {result} = renderHook(() => useResizableSidebar(OPTIONS));

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 900);
    });

    expect(result.current.width).toBe(388);
    expect(localStorage.getItem(OPTIONS.storageKey)).toBeNull();

    act(() => {
      pointer('pointerup', 900);
    });

    expect(localStorage.getItem(OPTIONS.storageKey)).toBe('388');
  });

  it('범위를 넘겨 끌어도 상한·하한에서 멈춘다', () => {
    const {result} = renderHook(() => useResizableSidebar(OPTIONS));

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 0);
    });
    expect(result.current.width).toBe(640);

    act(() => {
      pointer('pointermove', 2000);
    });
    expect(result.current.width).toBe(220);

    act(() => {
      pointer('pointerup', 2000);
    });
  });

  it('손을 떼면 더 이상 포인터를 따라가지 않는다', () => {
    const {result} = renderHook(() => useResizableSidebar(OPTIONS));

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 950);
      pointer('pointerup', 950);
    });
    act(() => {
      pointer('pointermove', 500);
    });

    expect(result.current.width).toBe(338);
    expect(document.body.style.cursor).toBe('');
  });
});
