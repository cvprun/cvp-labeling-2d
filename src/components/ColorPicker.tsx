import {type CSSProperties, useCallback, useRef, useState} from 'react';

import {ChevronDown, Pipette, Plus} from 'lucide-react';

import {useEditorI18n} from '@/i18n/useEditorI18n';
import {Input} from '@/ui/input';
import {Popover, PopoverContent, PopoverTrigger} from '@/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {cn} from '@/ui/cn';

/**
 * Controlled color picker inspired by Untitled UI: a saturation/value area, hue
 * and alpha sliders, a format selector (HEX/RGB/CSS/HSL/HSB), an editable value
 * + opacity field, and a saved-swatches row.
 *
 * The color is driven by `value`/`onChange` as a hex string: `#RRGGBB` when
 * opaque, `#RRGGBBAA` when translucent. An internal HSV+alpha state preserves
 * hue while dragging into grayscale and only re-syncs when `value` changes
 * externally (done during render with stored previous values — no effects).
 */

type ColorFormat = 'hex' | 'rgb' | 'css' | 'hsl' | 'hsb';

interface Rgb {
  r: number;
  g: number;
  b: number;
}
interface Hsva {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
  a: number; // 0..1
}

const FORMATS: {value: ColorFormat; label: string}[] = [
  {value: 'hex', label: 'Hex'},
  {value: 'rgb', label: 'RGB'},
  {value: 'css', label: 'CSS'},
  {value: 'hsl', label: 'HSL'},
  {value: 'hsb', label: 'HSB'},
];

const HUE_GRADIENT =
  'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)';

const CHECKERBOARD: CSSProperties = {
  backgroundColor: '#fff',
  backgroundImage:
    'linear-gradient(45deg, #c8c8c8 25%, transparent 25%), linear-gradient(-45deg, #c8c8c8 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c8c8c8 75%), linear-gradient(-45deg, transparent 75%, #c8c8c8 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
};

const SAVED_KEY = 'cvp.colorpicker.saved';
const DEFAULT_SAVED = [
  '#16A34A',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#A855F7',
  '#DB2777',
  '#DC2626',
  '#EA580C',
];

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function stripHash(v: string): string {
  return v.replace(/^#/, '');
}

function isHexLike(v: string): boolean {
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(
    v.trim()
  );
}

function byteToHex(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
}

function rgbToHex({r, g, b}: Rgb): string {
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`.toUpperCase();
}

function hsvToRgb({h, s, v}: {h: number; s: number; v: number}): Rgb {
  const c = v * s;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 1) [r, g] = [c, x];
  else if (hh < 2) [r, g] = [x, c];
  else if (hh < 3) [g, b] = [c, x];
  else if (hh < 4) [g, b] = [x, c];
  else if (hh < 5) [r, b] = [x, c];
  else [r, b] = [c, x];
  return {r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255};
}

function rgbToHsv({r, g, b}: Rgb): {h: number; s: number; v: number} {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h = h * 60;
    if (h < 0) h += 360;
  }
  return {h, s: max === 0 ? 0 : d / max, v: max};
}

function rgbToHsl({r, g, b}: Rgb): {h: number; s: number; l: number} {
  const {h, s, v} = rgbToHsv({r, g, b});
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return {h, s: sl, l};
}

function hslToRgb({h, s, l}: {h: number; s: number; l: number}): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 1) [r, g] = [c, x];
  else if (hh < 2) [r, g] = [x, c];
  else if (hh < 3) [g, b] = [c, x];
  else if (hh < 4) [g, b] = [x, c];
  else if (hh < 5) [r, b] = [x, c];
  else [r, b] = [c, x];
  return {r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255};
}

function hexToHsva(hex: string): Hsva {
  let h = stripHash(hex.trim());
  let a = 1;
  if (h.length === 3 || h.length === 4) {
    h = h
      .split('')
      .map(c => c + c)
      .join('');
  }
  if (h.length === 8) {
    a = parseInt(h.slice(6, 8), 16) / 255;
    h = h.slice(0, 6);
  }
  const n = parseInt(h.slice(0, 6) || '000000', 16);
  const rgb = {r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255};
  return {...rgbToHsv(rgb), a};
}

function hsvaToHex(c: Hsva): string {
  const base = rgbToHex(hsvToRgb(c));
  return c.a >= 1 ? base : `${base}${byteToHex(c.a * 255).toUpperCase()}`;
}

function solidHex(c: Hsva): string {
  return rgbToHex(hsvToRgb(c));
}

function formatColor(c: Hsva, format: ColorFormat): string {
  const rgb = hsvToRgb(c);
  const R = Math.round(rgb.r);
  const G = Math.round(rgb.g);
  const B = Math.round(rgb.b);
  switch (format) {
    case 'hex':
      return solidHex(c);
    case 'rgb':
      return `${R}, ${G}, ${B}`;
    case 'hsl': {
      const {h, s, l} = rgbToHsl(rgb);
      return `${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`;
    }
    case 'hsb':
      return `${Math.round(c.h)}, ${Math.round(c.s * 100)}%, ${Math.round(c.v * 100)}%`;
    case 'css':
      return c.a >= 1
        ? `rgb(${R}, ${G}, ${B})`
        : `rgba(${R}, ${G}, ${B}, ${Number(c.a.toFixed(2))})`;
  }
}

function numbersIn(str: string): number[] {
  return (str.match(/-?\d*\.?\d+/g) ?? []).map(Number);
}

/** Parse a value-field string for the given format. Alpha is returned only when
 *  the string carries it; callers keep the current alpha otherwise. */
function parseColor(
  str: string,
  format: ColorFormat
): {h: number; s: number; v: number; a?: number} | null {
  const s = str.trim();
  if (format === 'hex') {
    return isHexLike(s) ? hexToHsva(s.startsWith('#') ? s : `#${s}`) : null;
  }
  if (format === 'css') {
    if (s.startsWith('#')) return isHexLike(s) ? hexToHsva(s) : null;
    const n = numbersIn(s);
    const lower = s.toLowerCase();
    if (lower.startsWith('rgb') && n.length >= 3) {
      const hsv = rgbToHsv({
        r: clamp(n[0], 0, 255),
        g: clamp(n[1], 0, 255),
        b: clamp(n[2], 0, 255),
      });
      return {...hsv, a: n.length >= 4 ? clamp(n[3], 0, 1) : undefined};
    }
    if (lower.startsWith('hsl') && n.length >= 3) {
      const hsv = rgbToHsv(
        hslToRgb({h: n[0], s: clamp(n[1], 0, 100) / 100, l: clamp(n[2], 0, 100) / 100})
      );
      return {...hsv, a: n.length >= 4 ? clamp(n[3], 0, 1) : undefined};
    }
    return null;
  }
  const n = numbersIn(s);
  if (n.length < 3) return null;
  if (format === 'rgb') {
    return rgbToHsv({
      r: clamp(n[0], 0, 255),
      g: clamp(n[1], 0, 255),
      b: clamp(n[2], 0, 255),
    });
  }
  if (format === 'hsl') {
    return rgbToHsv(
      hslToRgb({h: n[0], s: clamp(n[1], 0, 100) / 100, l: clamp(n[2], 0, 100) / 100})
    );
  }
  // hsb
  return {
    h: ((n[0] % 360) + 360) % 360,
    s: clamp(n[1], 0, 100) / 100,
    v: clamp(n[2], 0, 100) / 100,
  };
}

const CHANNELS: Record<'rgb' | 'hsl' | 'hsb', string[]> = {
  rgb: ['R', 'G', 'B'],
  hsl: ['H', 'S', 'L'],
  hsb: ['H', 'S', 'B'],
};

/** Channel/value strings shown in the editable fields for the given format. */
function toFields(c: Hsva, format: ColorFormat): string[] {
  if (format === 'hex') return [solidHex(c)];
  if (format === 'css') return [formatColor(c, 'css')];
  const rgb = hsvToRgb(c);
  if (format === 'rgb') {
    return [Math.round(rgb.r), Math.round(rgb.g), Math.round(rgb.b)].map(String);
  }
  if (format === 'hsl') {
    const {h, s, l} = rgbToHsl(rgb);
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)].map(String);
  }
  return [Math.round(c.h), Math.round(c.s * 100), Math.round(c.v * 100)].map(String);
}

/** Build a color from the editable fields, keeping the current alpha. */
function fromFields(fields: string[], format: ColorFormat, alpha: number): Hsva | null {
  if (format === 'hex' || format === 'css') {
    const p = parseColor(fields[0] ?? '', format);
    return p ? {h: p.h, s: p.s, v: p.v, a: p.a ?? alpha} : null;
  }
  const n = fields.map(f => Number((f ?? '').trim()));
  if (n.length < 3 || n.some(x => !Number.isFinite(x))) return null;
  if (format === 'rgb') {
    return {
      ...rgbToHsv({
        r: clamp(n[0], 0, 255),
        g: clamp(n[1], 0, 255),
        b: clamp(n[2], 0, 255),
      }),
      a: alpha,
    };
  }
  if (format === 'hsl') {
    return {
      ...rgbToHsv(
        hslToRgb({h: n[0], s: clamp(n[1], 0, 100) / 100, l: clamp(n[2], 0, 100) / 100})
      ),
      a: alpha,
    };
  }
  return {
    h: ((n[0] % 360) + 360) % 360,
    s: clamp(n[1], 0, 100) / 100,
    v: clamp(n[2], 0, 100) / 100,
    a: alpha,
  };
}

function loadSaved(): string[] {
  if (typeof localStorage === 'undefined') return DEFAULT_SAVED;
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return DEFAULT_SAVED;
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr)
      ? arr.filter((x): x is string => typeof x === 'string')
      : DEFAULT_SAVED;
  } catch {
    return DEFAULT_SAVED;
  }
}

function persistSaved(list: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list));
  } catch {
    // ignore write errors
  }
}

type EyeDropperCtor = new () => {open: () => Promise<{sRGBHex: string}>};
function getEyeDropper(): EyeDropperCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as {EyeDropper?: EyeDropperCtor}).EyeDropper;
}

const THUMB =
  'pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]';

interface ColorPickerPanelProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  className?: string;
}

/** The inline picker surface (Untitled UI style). */
export function ColorPickerPanel({
  value,
  onChange,
  label,
  className,
}: ColorPickerPanelProps) {
  const {t} = useEditorI18n();
  const name = label ?? t('colorPicker.color');
  const [color, setColor] = useState<Hsva>(() => hexToHsva(value));
  const [lastValue, setLastValue] = useState(value);
  const [format, setFormat] = useState<ColorFormat>('hex');
  const [saved, setSaved] = useState<string[]>(() => loadSaved());

  // Re-sync from the controlled value when it changes externally.
  if (value.toLowerCase() !== lastValue.toLowerCase()) {
    setLastValue(value);
    if (isHexLike(value)) setColor(hexToHsva(value));
  }

  const emitted = hsvaToHex(color);

  // Value/opacity field drafts reset whenever the color or format changes (but
  // not while the user is mid-edit, since that doesn't change color/format).
  const draftKey = `${format}|${emitted}`;
  const [lastDraftKey, setLastDraftKey] = useState(draftKey);
  const [fieldDrafts, setFieldDrafts] = useState<string[]>(() =>
    toFields(color, format)
  );
  const [opacityDraft, setOpacityDraft] = useState(() =>
    String(Math.round(color.a * 100))
  );
  if (draftKey !== lastDraftKey) {
    setLastDraftKey(draftKey);
    setFieldDrafts(toFields(color, format));
    setOpacityDraft(String(Math.round(color.a * 100)));
  }

  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const alphaRef = useRef<HTMLDivElement>(null);

  const commit = useCallback(
    (next: Hsva) => {
      const hex = hsvaToHex(next);
      setColor(next);
      setLastValue(hex);
      onChange(hex);
    },
    [onChange]
  );

  const trackDrag = (
    ref: React.RefObject<HTMLDivElement | null>,
    handler: (fx: number, fy: number) => void
  ) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const apply = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      handler(
        clamp((cx - r.left) / r.width, 0, 1),
        clamp((cy - r.top) / r.height, 0, 1)
      );
    };
    return apply;
  };

  const startSv = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const base = color;
    const apply = trackDrag(svRef, (fx, fy) =>
      commit({h: base.h, s: fx, v: 1 - fy, a: base.a})
    );
    if (!apply) return;
    apply(e.clientX, e.clientY);
    const move = (ev: PointerEvent) => apply(ev.clientX, ev.clientY);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const startHue = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const base = color;
    const apply = trackDrag(hueRef, fx =>
      commit({h: fx * 360, s: base.s, v: base.v, a: base.a})
    );
    if (!apply) return;
    apply(e.clientX, e.clientY);
    const move = (ev: PointerEvent) => apply(ev.clientX, ev.clientY);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const startAlpha = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const base = color;
    const apply = trackDrag(alphaRef, fx =>
      commit({h: base.h, s: base.s, v: base.v, a: fx})
    );
    if (!apply) return;
    apply(e.clientX, e.clientY);
    const move = (ev: PointerEvent) => apply(ev.clientX, ev.clientY);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onSvKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    let {s, v} = color;
    if (e.key === 'ArrowLeft') s -= step;
    else if (e.key === 'ArrowRight') s += step;
    else if (e.key === 'ArrowUp') v += step;
    else if (e.key === 'ArrowDown') v -= step;
    else return;
    e.preventDefault();
    commit({h: color.h, s: clamp(s, 0, 1), v: clamp(v, 0, 1), a: color.a});
  };

  const onHueKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 12 : 3;
    let h = color.h;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') h -= step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') h += step;
    else return;
    e.preventDefault();
    commit({h: (h + 360) % 360, s: color.s, v: color.v, a: color.a});
  };

  const setField = (i: number, v: string) =>
    setFieldDrafts(prev => prev.map((x, j) => (j === i ? v : x)));

  const commitFields = () => {
    const next = fromFields(fieldDrafts, format, color.a);
    if (next) commit(next);
    else setFieldDrafts(toFields(color, format));
  };

  const commitOpacityField = () => {
    const n = numbersIn(opacityDraft)[0];
    if (Number.isFinite(n)) {
      commit({...color, a: clamp(n, 0, 100) / 100});
    } else {
      setOpacityDraft(String(Math.round(color.a * 100)));
    }
  };

  const EyeDropperImpl = getEyeDropper();
  const pickWithEyeDropper = async () => {
    if (!EyeDropperImpl) return;
    try {
      const {sRGBHex} = await new EyeDropperImpl().open();
      if (isHexLike(sRGBHex)) commit({...hexToHsva(sRGBHex), a: color.a});
    } catch {
      // cancelled
    }
  };

  const addToSaved = () => {
    setSaved(prev => {
      const next = [
        emitted,
        ...prev.filter(c => c.toLowerCase() !== emitted.toLowerCase()),
      ].slice(0, 16);
      persistSaved(next);
      return next;
    });
  };

  const hue = solidHex({h: color.h, s: 1, v: 1, a: 1});
  const solid = solidHex(color);

  const onEnter = (e: React.KeyboardEvent, fn: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fn();
    }
  };

  return (
    <div className={cn('w-full select-none space-y-3', className)}>
      {/* Saturation / value */}
      <div
        ref={svRef}
        role="slider"
        aria-label={t('colorPicker.saturation', {name})}
        aria-valuetext={emitted}
        tabIndex={0}
        onPointerDown={startSv}
        onKeyDown={onSvKey}
        className="relative h-40 w-full touch-none rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        style={{
          cursor: 'crosshair',
          backgroundColor: hue,
          backgroundImage:
            'linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, rgba(255,255,255,0))',
        }}
      >
        <span
          className={THUMB}
          style={{
            left: `${color.s * 100}%`,
            top: `${(1 - color.v) * 100}%`,
            backgroundColor: solid,
          }}
        />
      </div>

      {/* Hue + alpha sliders, with the eyedropper alongside */}
      <div className="flex items-stretch gap-2">
        {EyeDropperImpl && (
          <button
            type="button"
            aria-label={t('colorPicker.eyeDropper')}
            onClick={() => void pickWithEyeDropper()}
            className="flex w-9 shrink-0 items-center justify-center rounded-md border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Pipette className="h-4 w-4" />
          </button>
        )}
        <div className="flex flex-1 flex-col justify-center gap-2">
          <div
            ref={hueRef}
            role="slider"
            aria-label={t('colorPicker.hue', {name})}
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(color.h)}
            tabIndex={0}
            onPointerDown={startHue}
            onKeyDown={onHueKey}
            className="relative h-3 w-full touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            style={{cursor: 'pointer', backgroundImage: HUE_GRADIENT}}
          >
            <span
              className={cn(THUMB, 'top-1/2')}
              style={{left: `${(color.h / 360) * 100}%`, backgroundColor: hue}}
            />
          </div>
          <div
            ref={alphaRef}
            role="slider"
            aria-label={t('colorPicker.alpha', {name})}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(color.a * 100)}
            tabIndex={0}
            onPointerDown={startAlpha}
            className="relative h-3 w-full touch-none rounded-full"
            style={{...CHECKERBOARD, cursor: 'pointer'}}
          >
            <div
              className="absolute inset-0 rounded-full"
              style={{
                backgroundImage: `linear-gradient(to right, ${solid}00, ${solid})`,
              }}
            />
            <span
              className={cn(THUMB, 'top-1/2')}
              style={{left: `${color.a * 100}%`, backgroundColor: solid}}
            />
          </div>
        </div>
      </div>

      {/* Format selector + value field(s) + opacity */}
      <div className="flex items-center gap-1.5">
        <Select value={format} onValueChange={v => setFormat(v as ColorFormat)}>
          <SelectTrigger
            className="h-9 w-[68px] shrink-0 px-2 text-xs"
            aria-label={t('colorPicker.format', {name})}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FORMATS.map(f => (
              <SelectItem key={f.value} value={f.value} className="text-xs">
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {format === 'rgb' || format === 'hsl' || format === 'hsb' ? (
          <div className="flex min-w-0 flex-1 gap-1">
            {CHANNELS[format].map((ch, i) => (
              <Input
                key={ch}
                value={fieldDrafts[i] ?? ''}
                onChange={e => setField(i, e.target.value.replace(/[^\d]/g, ''))}
                onBlur={commitFields}
                onKeyDown={e => onEnter(e, commitFields)}
                inputMode="numeric"
                title={ch}
                aria-label={`${name} ${ch}`}
                className="min-w-0 flex-1 px-1 text-center font-mono text-xs"
              />
            ))}
          </div>
        ) : (
          <div className="relative min-w-0 flex-1">
            <span
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full ring-1 ring-inset ring-black/10"
              style={{backgroundColor: solid}}
              aria-hidden="true"
            />
            <Input
              value={fieldDrafts[0] ?? ''}
              onChange={e => setField(0, e.target.value)}
              onBlur={commitFields}
              onKeyDown={e => onEnter(e, commitFields)}
              spellCheck={false}
              aria-label={t('colorPicker.value', {name})}
              className="pl-8 font-mono text-xs uppercase"
            />
          </div>
        )}

        {/* CSS carries its own alpha (rgba), so no separate opacity field. */}
        {format !== 'css' && (
          <div className="relative w-[52px] shrink-0">
            <Input
              value={opacityDraft}
              onChange={e => setOpacityDraft(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={commitOpacityField}
              onKeyDown={e => onEnter(e, commitOpacityField)}
              inputMode="numeric"
              aria-label={t('colorPicker.opacity', {name})}
              className="pl-1.5 pr-4 text-center font-mono text-xs"
            />
            <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
              %
            </span>
          </div>
        )}
      </div>

      {/* Saved */}
      <div className="space-y-2 border-t pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            {t('colorPicker.saved')}
          </span>
          <button
            type="button"
            onClick={addToSaved}
            className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('colorPicker.add')}
          </button>
        </div>
        {/* Fixed 8-per-row grid spread across the full width; capped at two rows.
            No overflow clip so the hover scale isn't cut off. */}
        <div
          className="grid gap-y-2.5"
          style={{
            gridTemplateColumns: 'repeat(8, max-content)',
            justifyContent: 'space-between',
          }}
        >
          {saved.slice(0, 16).map((c, i) => (
            <button
              key={`${c}-${i}`}
              type="button"
              aria-label={c}
              onClick={() => commit({...hexToHsva(c), a: color.a})}
              className="h-6 w-6 rounded-full ring-1 ring-inset ring-black/10 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{backgroundColor: c}}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface ColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Form-ready color picker: a swatch + hex trigger that opens the picker panel in
 * a popover. Fully controlled via `value`/`onChange`.
 */
export default function ColorPicker({
  value,
  onChange,
  label,
  disabled = false,
  className,
}: ColorPickerProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          className={cn(
            'flex h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
            className
          )}
        >
          <span
            className="h-5 w-5 rounded-md ring-1 ring-inset ring-black/10"
            style={{backgroundColor: value}}
            aria-hidden="true"
          />
          <span className="truncate font-mono uppercase">{value}</span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      {/* When opened from inside a modal Dialog, the body gets
          `pointer-events: none`; the portalled panel inherits it and becomes
          unclickable. Re-enable pointer events on the panel itself (rather than
          making the Popover `modal`, which leaves the body stuck on Esc-close). */}
      <PopoverContent align="start" className="w-80" style={{pointerEvents: 'auto'}}>
        <ColorPickerPanel value={value} onChange={onChange} label={label} />
      </PopoverContent>
    </Popover>
  );
}
