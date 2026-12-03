import {fireEvent, render, screen} from '@testing-library/react';
import {describe, it, expect, vi} from 'vitest';

import ParameterSlider from '@/components/ParameterSlider';

describe('ParameterSlider', () => {
  it('renders label and current value at the configured precision', () => {
    render(
      <ParameterSlider label="Focal" min={0} max={100} value={25.456} precision={2} />
    );
    expect(screen.getByText('Focal')).toBeInTheDocument();
    expect(screen.getByTestId('parameter-slider-input')).toHaveValue(25.46);
  });

  it('fires onChange when the number input changes within range', () => {
    const onChange = vi.fn();
    render(
      <ParameterSlider label="Focal" min={0} max={100} value={25} onChange={onChange} />
    );
    fireEvent.change(screen.getByTestId('parameter-slider-input'), {
      target: {value: '40'},
    });
    expect(onChange).toHaveBeenCalledWith(40);
  });

  it('clamps numbers entered outside the range', () => {
    const onChange = vi.fn();
    render(
      <ParameterSlider label="Focal" min={10} max={50} value={25} onChange={onChange} />
    );
    fireEvent.change(screen.getByTestId('parameter-slider-input'), {
      target: {value: '999'},
    });
    expect(onChange).toHaveBeenLastCalledWith(50);
  });

  it('renders a unit label when provided', () => {
    render(<ParameterSlider label="WD" unit="mm" min={0} max={1000} value={500} />);
    expect(screen.getByText('mm')).toBeInTheDocument();
  });
});
