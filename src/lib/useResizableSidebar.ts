import {useCallback, useRef, useState} from 'react';

export interface ResizableSidebarOptions {
  /** 손을 뗄 때 폭을 적어 두는 localStorage 키. 화면마다 따로 기억한다. */
  storageKey: string;
  min: number;
  max: number;
  defaultWidth: number;
}

export interface ResizableSidebar {
  width: number;
  /** 구분선에서 포인터를 누른 자리(`clientX`)로 끌기를 시작한다. */
  startResize: (clientX: number) => void;
}

/**
 * 오른쪽 사이드바의 폭을 구분선 끌기로 바꾼다(라벨링 에디터·트윈 에디터 공용).
 *
 * 구분선이 사이드바의 왼쪽 가장자리에 붙어 있으므로 왼쪽으로 끌수록 넓어진다. 끄는
 * 동안에는 상태만 바꾸고 손을 뗄 때 한 번 저장한다 — 움직일 때마다 쓰면 끄는 내내
 * localStorage 에 쓰기가 몰린다.
 */
export function useResizableSidebar({
  storageKey,
  min,
  max,
  defaultWidth,
}: ResizableSidebarOptions): ResizableSidebar {
  const [width, setWidth] = useState(() =>
    loadWidth(storageKey, min, max, defaultWidth)
  );
  // 폭은 이 훅의 끌기로만 바뀐다. 끄는 도중의 값을 ref 로 들고 있어야 손을 뗄 때
  // 마지막 값을 저장할 수 있다(이벤트 처리기는 시작 시점의 클로저를 잡는다).
  const widthRef = useRef(width);

  const startResize = useCallback(
    (clientX: number) => {
      const startWidth = widthRef.current;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      const onMove = (event: PointerEvent) => {
        const next = Math.min(
          max,
          Math.max(min, startWidth + (clientX - event.clientX))
        );
        widthRef.current = next;
        setWidth(next);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        try {
          localStorage.setItem(storageKey, String(widthRef.current));
        } catch {
          // 사생활 보호 모드·용량 초과면 다음 방문에 기억하지 못할 뿐이다.
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [storageKey, min, max]
  );

  return {width, startResize};
}

/** 저장된 폭이 없거나 범위를 벗어나면(상수를 바꾼 뒤의 옛 값) 기본 폭으로 시작한다. */
function loadWidth(
  storageKey: string,
  min: number,
  max: number,
  defaultWidth: number
): number {
  try {
    const raw = localStorage.getItem(storageKey);
    const width = raw === null ? Number.NaN : Number(raw);
    if (Number.isFinite(width) && width >= min && width <= max) {
      return width;
    }
  } catch {
    // localStorage 를 쓸 수 없는 환경이다.
  }
  return defaultWidth;
}
