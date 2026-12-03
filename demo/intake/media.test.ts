import {afterEach, describe, expect, it, vi} from 'vitest';

import {mediaKindOf, mediaMimeOf, readMediaInfo} from '~/intake/media';

describe('mediaKindOf', () => {
  it.each([
    ['photo.PNG', '', 'image'],
    ['a.jpg', 'image/jpeg', 'image'],
    ['a.jpeg', '', 'image'],
    ['a.webp', '', 'image'],
    ['a.bmp', '', 'image'],
    ['a.gif', '', 'image'],
    ['clip.mp4', '', 'video'],
    ['clip.webm', '', 'video'],
    ['clip.MOV', 'video/quicktime', 'video'],
  ])('reads %s (%s) as %s', (name, type, kind) => {
    expect(mediaKindOf({name, type})).toBe(kind);
  });

  it('skips extensions it cannot draw, whatever the MIME says', () => {
    expect(mediaKindOf({name: 'scan.tiff', type: 'image/tiff'})).toBeNull();
    expect(mediaKindOf({name: 'notes.txt', type: 'text/plain'})).toBeNull();
    expect(mediaKindOf({name: 'cloud.ply', type: ''})).toBeNull();
    expect(mediaKindOf({name: 'frame.png.txt', type: 'image/png'})).toBeNull();
  });

  it('falls back to the MIME without an extension', () => {
    expect(mediaKindOf({name: 'pasted', type: 'image/png'})).toBe('image');
    expect(mediaKindOf({name: 'recording', type: 'video/webm'})).toBe('video');
    expect(mediaKindOf({name: 'blob', type: 'application/octet-stream'})).toBeNull();
  });
});

describe('mediaMimeOf', () => {
  it('prefers the browser MIME and falls back to the extension', () => {
    expect(mediaMimeOf({name: 'a.png', type: 'image/png'})).toBe('image/png');
    expect(mediaMimeOf({name: 'a.jpg', type: ''})).toBe('image/jpeg');
    expect(mediaMimeOf({name: 'clip.mov', type: ''})).toBe('video/quicktime');
    expect(mediaMimeOf({name: 'odd', type: ''})).toBe('application/octet-stream');
  });
});

describe('readMediaInfo', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the image size and closes the bitmap', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.resolve({width: 640, height: 480, close}))
    );
    await expect(
      readMediaInfo(new File(['x'], 'a.png', {type: 'image/png'}), 'image')
    ).resolves.toEqual({width: 640, height: 480, duration: null});
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('rejects an image the browser cannot decode', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new DOMException('bad', 'InvalidStateError')))
    );
    await expect(readMediaInfo(new File(['x'], 'a.png'), 'image')).rejects.toThrow();
  });
});
