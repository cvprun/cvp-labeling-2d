import type {ClassRow} from '@/types/dataset';

/** 색을 고르는 데 쓰는 클래스 칸. 앱의 클래스 행도 그대로 넘길 수 있다. */
export type ColorClass = Pick<ClassRow, 'id' | 'color'>;

/** Shown when an annotation points at a class that is missing or has no color. */
const DEFAULT_CLASS_COLOR = '#22c55e';

/** The editor's "color by" display setting, mirrored from the editor store. */
export type AnnotationColorMode = 'class' | 'instance';

/** Palette color of an annotation's class. */
export function classColor(classes: readonly ColorClass[], classId: string): string {
  return classes.find(c => c.id === classId)?.color ?? DEFAULT_CLASS_COLOR;
}

/** 색상환의 60° 구간마다 (r, g, b) 에 놓이는 크로마 · 중간값. */
function hueSector(h: number, c: number, x: number): [number, number, number] {
  if (h < 60) {
    return [c, x, 0];
  }
  if (h < 120) {
    return [x, c, 0];
  }
  if (h < 180) {
    return [0, c, x];
  }
  if (h < 240) {
    return [0, x, c];
  }
  if (h < 300) {
    return [x, 0, c];
  }
  return [c, 0, x];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = hueSector(h, c, x);
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Stable per-instance color derived from the annotation id (instance mode). */
export function instanceColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hslToHex(hash % 360, 0.68, 0.55);
}

/** Display color for one annotation under the editor's color mode. */
export function annotationColor(
  annotationId: string,
  classId: string,
  classes: readonly ColorClass[],
  mode: AnnotationColorMode
): string {
  return mode === 'instance'
    ? instanceColor(annotationId)
    : classColor(classes, classId);
}

/** 0..1 opacity -> two-digit hex alpha suffix for `#rrggbbaa` color strings. */
export function alphaHex(opacity: number): string {
  const a = Math.max(0, Math.min(255, Math.round(opacity * 255)));
  return a.toString(16).padStart(2, '0');
}

/** Drop any alpha channel from a hex color so we can append our own opacity. */
export function hex6(color: string): string {
  const h = color.replace('#', '');
  if (h.length === 3) {
    return `#${h
      .split('')
      .map(c => c + c)
      .join('')}`;
  }
  if (h.length >= 6) {
    return `#${h.slice(0, 6)}`;
  }
  return color;
}
