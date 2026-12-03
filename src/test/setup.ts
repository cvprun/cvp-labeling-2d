import '@testing-library/jest-dom/vitest';
import {cleanup, configure} from '@testing-library/react';
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {afterEach} from 'vitest';

// 라이브러리 시험의 준비. labeling.cvp.run 의 src/test/setup.ts 에서 편집기 시험이 기대는 것만 옮겼다
// (앱 훅의 mock 과 recharts 상자는 뺐다).

// 문구 묶음(`editor2dI18n`)은 등록하지 않는다. 시험은 `t` 가 돌려주는 키(`annotate.…`)로 요소를 찾는다.
void i18n.use(initReactI18next).init({
  resources: {},
  lng: 'ko',
  fallbackLng: false,
  interpolation: {escapeValue: false},
  initAsync: false,
});

// Radix Select 가 부르는 API 가 jsdom 에 없다. 목록을 열고 고르는 테스트가 돌게 빈 구현을 둔다.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// `findBy*` · `waitFor` 의 예산. 조건이 참이 되면 바로 끝나므로 결과는 기계 속도와 무관하다.
configure({asyncUtilTimeout: 10_000});

// Break Radix focus-scope infinite recursion in jsdom.
//
// jsdom dispatches focus/blur events synchronously, so when a Radix Select
// (which portals its content outside the Dialog) opens inside a Dialog with a
// trapped FocusScope, the Dialog's `focusout` handler refocuses the trigger,
// which blurs the Select item, which fires `focusout` again — an unbounded
// ping-pong that real browsers avoid (focusing the already-focused element is a
// no-op there). Guard against *synchronously re-entrant* focus() calls so the
// loop terminates after the first focus settles. Sequential (non-nested) focus
// calls are unaffected because the flag resets before the call returns.
{
  const originalFocus = HTMLElement.prototype.focus;
  let focusing = false;
  HTMLElement.prototype.focus = function (this: HTMLElement, ...args) {
    if (focusing) return;
    focusing = true;
    try {
      originalFocus.apply(this, args);
    } finally {
      focusing = false;
    }
  };
}

// Mock getContext for canvas
// jsdom provides a stub that returns null if the 'canvas' package is not installed.
// We override it here to avoid tests failing and silence the "Not implemented" warning.
{
  // @ts-expect-error - Mocking for tests
  HTMLCanvasElement.prototype.getContext = function (type: string) {
    if (type !== '2d') return null;
    return {
      fillRect: () => {},
      clearRect: () => {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
      putImageData: () => {},
      createImageData: () => ({
        data: new Uint8ClampedArray(0),
      }),
      setTransform: () => {},
      drawImage: () => {},
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      stroke: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      arc: () => {},
      fill: () => {},
      measureText: () => ({width: 0}),
      transform: () => {},
      rect: () => {},
      roundRect: () => {},
      clip: () => {},
    };
  };
}

// ImageData for jsdom
// jsdom 은 `canvas` 패키지가 없으면 ImageData 를 두지 않는다. 마스크를 픽셀 버퍼로 바꾸는 코드
// (lib/bitmap · 브러시 미리보기)를 시험할 수 있도록 브라우저와 같은 모양의 최소 구현을 둔다.
// 브라우저처럼 크기가 0 이거나 버퍼 길이가 맞지 않으면 던진다.
{
  class ImageDataStub {
    readonly data: Uint8ClampedArray;
    readonly width: number;
    readonly height: number;
    readonly colorSpace = 'srgb';

    constructor(
      dataOrWidth: Uint8ClampedArray | number,
      widthOrHeight: number,
      height?: number
    ) {
      if (typeof dataOrWidth === 'number') {
        this.width = dataOrWidth;
        this.height = widthOrHeight;
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = dataOrWidth;
        this.width = widthOrHeight;
        this.height = height ?? dataOrWidth.length / 4 / widthOrHeight;
      }
      const sized =
        Number.isInteger(this.width) &&
        Number.isInteger(this.height) &&
        this.width > 0 &&
        this.height > 0;
      if (!sized || this.data.length !== this.width * this.height * 4) {
        throw new RangeError(
          `ImageData: ${this.width}x${this.height} 크기와 버퍼 길이 ${this.data.length} 가 맞지 않는다`
        );
      }
    }
  }
  globalThis.ImageData ??= ImageDataStub as unknown as typeof ImageData;
}

// Media playback for jsdom
// jsdom has no media pipeline: `load`, `pause` and `play` are shells that print
// "Not implemented" to stderr. Unmount cleanups call them, and a file's
// `vi.restoreAllMocks()` runs before RTL `cleanup()` (afterEach runs in reverse
// registration order), so a restored spy falls back to the shell. Give the
// environment quiet defaults instead; tests still layer `vi.spyOn` on top.
{
  HTMLMediaElement.prototype.load = function () {};
  HTMLMediaElement.prototype.pause = function () {};
  HTMLMediaElement.prototype.play = function () {
    return Promise.resolve();
  };
}

// Range geometry for jsdom
// jsdom's Range has no getClientRects/getBoundingClientRect. CodeMirror measures
// text through a scratch Range and logs a TypeError on every layout pass without
// them. Report an empty box, as a collapsed range would.
{
  const emptyRect = (): DOMRect =>
    ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  if (typeof Range.prototype.getClientRects !== 'function') {
    Range.prototype.getClientRects = () =>
      Object.assign([], {item: () => null}) as unknown as DOMRectList;
  }
  if (typeof Range.prototype.getBoundingClientRect !== 'function') {
    Range.prototype.getBoundingClientRect = emptyRect;
  }
}

// Blob read methods for jsdom
// jsdom's Blob implements none of arrayBuffer/text/stream, so read through
// FileReader — the one path it does have. All three must be filled in together:
// undici treats an object as blob-like as soon as arrayBuffer exists and then
// calls stream() on it, so a partial polyfill breaks `new Response(blob)`.
{
  if (typeof Blob.prototype.arrayBuffer !== 'function') {
    Blob.prototype.arrayBuffer = function (this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(this);
      });
    };
  }
  if (typeof Blob.prototype.text !== 'function') {
    Blob.prototype.text = function (this: Blob) {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(this);
      });
    };
  }
  if (typeof Blob.prototype.stream !== 'function') {
    Blob.prototype.stream = function (this: Blob) {
      return new ReadableStream({
        start: async controller => {
          controller.enqueue(new Uint8Array(await this.arrayBuffer()));
          controller.close();
        },
      });
    } as typeof Blob.prototype.stream;
  }
}

// Mock matchMedia for jsdom (used by theme/system color-scheme detection)
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

// jsdom 에는 elementFromPoint 가 없다. 포인터 아래 요소를 찾는 부품(편집기 캔버스 등)이 타이머
// 안에서 부르면 테스트가 끝난 뒤 미처리 오류가 난다.
if (typeof document.elementFromPoint !== 'function') {
  document.elementFromPoint = () => null;
}

afterEach(() => {
  cleanup();
});
