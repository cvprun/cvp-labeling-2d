import {useCallback, useRef, type ComponentProps} from 'react';

import {ChevronDown, ChevronUp} from 'lucide-react';

import {Input} from '@/ui/input';
import {cn} from '@/ui/cn';

/** 스피너 버튼 크기. 입력 높이에 맞춰 고른다 (md: h-8 이상, sm: h-6~h-7, xs: h-5). */
export type NumberInputSize = 'md' | 'sm' | 'xs';

const SPINNER_STYLES: Record<
  NumberInputSize,
  {padding: string; column: string; icon: string}
> = {
  md: {padding: 'pr-8', column: 'w-6', icon: 'size-3'},
  sm: {padding: 'pr-7', column: 'w-5', icon: 'size-2.5'},
  xs: {padding: 'pr-5', column: 'w-4', icon: 'size-2'},
};

interface NumberInputProps extends Omit<ComponentProps<typeof Input>, 'type'> {
  spinnerSize?: NumberInputSize;
  /** relative 래퍼에 붙는 클래스 — 폭·flex 등 바깥 레이아웃은 여기로 준다. */
  wrapperClassName?: string;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** 현재 값에서 한 스텝 이동한 값. step="any"나 빈 값도 1씩 움직인다. */
function stepNumberValue(
  current: string,
  delta: 1 | -1,
  step?: unknown,
  min?: unknown,
  max?: unknown
): string {
  const stepSize = toFiniteNumber(step);
  const amount = stepSize !== undefined && stepSize > 0 ? stepSize : 1;
  const base = toFiniteNumber(current) ?? 0;

  // 0.1 + 0.2 같은 부동소수 잔여를 유효숫자로 잘라낸다.
  let next = Number((base + delta * amount).toPrecision(15));

  const lower = toFiniteNumber(min);
  const upper = toFiniteNumber(max);
  if (lower !== undefined && next < lower) {
    next = lower;
  }
  if (upper !== undefined && next > upper) {
    next = upper;
  }
  return String(next);
}

/**
 * React의 value 추적기를 우회하지 않도록 네이티브 setter로 값을 넣고 input 이벤트를 발생시킨다.
 * 사용처의 `onChange={e => ...e.target.value}` 핸들러가 그대로 동작한다.
 */
function emitValue(el: HTMLInputElement, next: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )?.set;
  if (setter) {
    setter.call(el, next);
  } else {
    el.value = next;
  }
  el.dispatchEvent(new Event('input', {bubbles: true}));
}

export default function NumberInput({
  spinnerSize = 'md',
  wrapperClassName,
  className,
  disabled,
  readOnly,
  ref,
  ...props
}: NumberInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const spinner = SPINNER_STYLES[spinnerSize];

  const mergeRef = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  const step = (delta: 1 | -1) => {
    const el = inputRef.current;
    if (!el || disabled || readOnly) {
      return;
    }
    el.focus();
    emitValue(el, stepNumberValue(el.value, delta, props.step, props.min, props.max));
  };

  const current = toFiniteNumber(props.value);
  const lower = toFiniteNumber(props.min);
  const upper = toFiniteNumber(props.max);
  const locked = disabled === true || readOnly === true;
  const atMax =
    locked || (current !== undefined && upper !== undefined && current >= upper);
  const atMin =
    locked || (current !== undefined && lower !== undefined && current <= lower);

  return (
    <div className={cn('relative', wrapperClassName)}>
      <Input
        {...props}
        ref={mergeRef}
        type="number"
        disabled={disabled}
        readOnly={readOnly}
        className={cn('no-native-spinner', className, spinner.padding)}
      />
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-y-0 right-0 flex flex-col overflow-hidden rounded-r-md border-l border-input',
          spinner.column,
          disabled && 'opacity-50'
        )}
      >
        <button
          type="button"
          tabIndex={-1}
          disabled={atMax}
          aria-label="Increment"
          onMouseDown={e => e.preventDefault()}
          onClick={() => step(1)}
          className="group/step flex flex-1 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-accent disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronUp
            className={cn(
              'transition-transform group-hover/step:-translate-y-px',
              spinner.icon
            )}
            strokeWidth={2.25}
          />
        </button>
        <div className="h-px bg-input" />
        <button
          type="button"
          tabIndex={-1}
          disabled={atMin}
          aria-label="Decrement"
          onMouseDown={e => e.preventDefault()}
          onClick={() => step(-1)}
          className="group/step flex flex-1 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-accent disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronDown
            className={cn(
              'transition-transform group-hover/step:translate-y-px',
              spinner.icon
            )}
            strokeWidth={2.25}
          />
        </button>
      </div>
    </div>
  );
}
