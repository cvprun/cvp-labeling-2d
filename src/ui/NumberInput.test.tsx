import type {ChangeEvent} from 'react';

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, it, expect, vi} from 'vitest';

import NumberInput from '@/ui/NumberInput';

/**
 * `e.target`은 살아있는 DOM 노드라, 제어 입력에서는 핸들러가 끝난 뒤 React가 값을
 * prop으로 되돌린다. 실제 사용처처럼 핸들러 안에서 즉시 읽어 둔다.
 */
function captureChanges() {
  const values: string[] = [];
  const onChange = vi.fn((e: ChangeEvent<HTMLInputElement>) => {
    values.push(e.target.value);
  });
  return {values, onChange};
}

describe('NumberInput', () => {
  it('steps up by the step attribute and reports it through onChange', () => {
    const {values, onChange} = captureChanges();
    render(<NumberInput value={3} step={0.5} onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Increment'));

    expect(values).toEqual(['3.5']);
  });

  it('steps by 1 when step is "any"', () => {
    const {values, onChange} = captureChanges();
    render(<NumberInput value={0.25} step="any" onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Increment'));

    expect(values).toEqual(['1.25']);
  });

  it('keeps fractional results free of float noise', () => {
    const {values, onChange} = captureChanges();
    render(<NumberInput value={0.1} step={0.2} onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Increment'));

    expect(values).toEqual(['0.3']);
  });

  it('starts from zero when the field is empty', () => {
    const {values, onChange} = captureChanges();
    render(<NumberInput value="" onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Increment'));

    expect(values).toEqual(['1']);
  });

  it('clamps a step that would overshoot min', () => {
    const {values, onChange} = captureChanges();
    render(<NumberInput value={2} min={1} step={5} onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Decrement'));

    expect(values).toEqual(['1']);
  });

  it('locks the button that would leave the allowed range', () => {
    render(<NumberInput value={5} min={0} max={5} onChange={vi.fn()} />);

    expect(screen.getByLabelText('Increment')).toBeDisabled();
    expect(screen.getByLabelText('Decrement')).not.toBeDisabled();
  });

  it('does nothing while disabled', () => {
    const onChange = vi.fn();
    render(<NumberInput value={3} disabled onChange={onChange} />);

    fireEvent.click(screen.getByLabelText('Increment'));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves focus on the input so blur-commit editors keep their draft', () => {
    render(<NumberInput value={3} onChange={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('Increment'));

    expect(screen.getByRole('spinbutton')).toHaveFocus();
  });

  it('hides the native spinner and keeps caller classes on the input', () => {
    render(
      <NumberInput
        value={3}
        onChange={vi.fn()}
        className="h-7 text-xs"
        wrapperClassName="w-24"
      />
    );

    const input = screen.getByRole('spinbutton');
    expect(input).toHaveClass('no-native-spinner', 'h-7', 'text-xs');
    expect(input.parentElement).toHaveClass('w-24');
  });
});
