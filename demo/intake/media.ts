/**
 * 놓인 파일이 이미지 · 동영상인지 가리고 크기 · 길이를 읽는다. labeling.cvp.run 의 업로드(`lib/metadata-extract.ts`)와
 * 같은 값을 채운다: 이미지는 폭 · 높이, 동영상은 폭 · 높이 · 길이(초). 동영상의 `frame_count` 는 비워 두고
 * (labeling 도 채우지 않는다) 편집기가 동영상을 열 때 길이 × 30 fps 로 정한다.
 */

export type MediaKind = 'image' | 'video';

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] as const;
export const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov'] as const;

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  bmp: 'image/bmp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

const KIND_BY_MIME: Record<string, MediaKind> = Object.fromEntries(
  Object.entries(MIME_BY_EXTENSION).map(([ext, mime]) => [
    mime,
    (VIDEO_EXTENSIONS as readonly string[]).includes(ext) ? 'video' : 'image',
  ])
);

function extensionOf(name: string): string | null {
  const match = /\.([^./]+)$/.exec(name);
  return match ? match[1].toLowerCase() : null;
}

/**
 * 파일의 종류. 확장자가 있으면 확장자로만 가린다(브라우저가 그리지 못하는 `image/tiff` 등을 받지 않는다).
 * 확장자가 없으면 받는 MIME 인지 본다. 모르면 `null`.
 */
export function mediaKindOf(file: {name: string; type: string}): MediaKind | null {
  const ext = extensionOf(file.name);
  if (ext !== null) {
    if ((IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return 'image';
    if ((VIDEO_EXTENSIONS as readonly string[]).includes(ext)) return 'video';
    return null;
  }
  return KIND_BY_MIME[file.type] ?? null;
}

/** 샘플 행의 MIME. 브라우저가 준 값이 없으면 확장자에서 정한다. */
export function mediaMimeOf(file: {name: string; type: string}): string {
  if (file.type) return file.type;
  const ext = extensionOf(file.name);
  return (ext && MIME_BY_EXTENSION[ext]) || 'application/octet-stream';
}

export interface MediaInfo {
  width: number;
  height: number;
  /** 동영상의 길이(초). 이미지는 `null`. */
  duration: number | null;
}

async function imageInfo(file: File): Promise<MediaInfo> {
  const bitmap = await createImageBitmap(file);
  try {
    return {width: bitmap.width, height: bitmap.height, duration: null};
  } finally {
    bitmap.close();
  }
}

function videoInfo(file: File): Promise<MediaInfo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const done = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
    };
    video.onloadedmetadata = () => {
      const info = {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: Number.isFinite(video.duration) ? video.duration : null,
      };
      done();
      resolve(info);
    };
    video.onerror = () => {
      done();
      reject(new Error(`동영상을 읽지 못했습니다: ${file.name}`));
    };
    video.src = url;
  });
}

/** 이미지 · 동영상의 크기와 길이. 브라우저가 풀지 못하면 거절한다. */
export function readMediaInfo(file: File, kind: MediaKind): Promise<MediaInfo> {
  return kind === 'image' ? imageInfo(file) : videoInfo(file);
}
