import {useId, type ChangeEvent} from 'react';

import NumberInput from '@/ui/NumberInput';
import {Slider} from '@/ui/slider';
import {cn} from '@/ui/cn';

interface ParameterSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  precision?: number;
  helperText?: string;
  disabled?: boolean;
  onChange?: (value: number) => void;
  className?: string;
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export default function ParameterSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  precision = 0,
  helperText,
  disabled = false,
  onChange,
  className,
}: ParameterSliderProps) {
  const inputId = useId();

  function handleSlider(values: number[]) {
    const next = values[0];
    if (next === undefined || next === value) return;
    onChange?.(next);
  }

  function handleNumber(event: ChangeEvent<HTMLInputElement>) {
    const parsed = parseFloat(event.target.value);
    if (Number.isNaN(parsed)) return;
    const next = clamp(parsed, min, max);
    if (next === value) return;
    onChange?.(next);
  }

  const display = Number.isFinite(value) ? value.toFixed(precision) : '—';

  return (
    <div className={cn('space-y-1.5', className)} data-testid="parameter-slider">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <NumberInput
            id={inputId}
            spinnerSize="sm"
            inputMode="decimal"
            value={display}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onChange={handleNumber}
            data-testid="parameter-slider-input"
            wrapperClassName="w-20"
            className="bg-transparent px-2 text-right shadow-sm"
          />
          {unit && <span className="w-10 text-xs text-muted-foreground">{unit}</span>}
        </div>
      </div>
      <Slider
        value={[clamp(value, min, max)]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={handleSlider}
        aria-label={label}
        data-testid="parameter-slider-track"
      />
      {helperText && <p className="text-xs text-muted-foreground">{helperText}</p>}
    </div>
  );
}
