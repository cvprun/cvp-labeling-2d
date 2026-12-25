import {useState} from 'react';

import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ColorPicker, {ColorPickerPanel} from '@/components/ColorPicker';

describe('ColorPicker', () => {
  it('renders the trigger with the current value', () => {
    render(<ColorPicker value="#007AFF" onChange={vi.fn()} label="Color" />);
    expect(screen.getByText('#007AFF')).toBeInTheDocument();
  });

  it('shows the hex value in the value field', () => {
    render(<ColorPickerPanel value="#FF8800" onChange={vi.fn()} label="Color" />);
    expect(screen.getByLabelText('colorPicker.value')).toHaveValue('#FF8800');
  });

  it('emits a normalized hex when a value is typed and committed', async () => {
    const onChange = vi.fn();
    function Harness() {
      const [color, setColor] = useState('#000000');
      return (
        <ColorPickerPanel
          value={color}
          onChange={v => {
            onChange(v);
            setColor(v);
          }}
          label="Color"
        />
      );
    }
    render(<Harness />);
    const input = screen.getByLabelText('colorPicker.value');
    await userEvent.clear(input);
    await userEvent.type(input, 'ff8800');
    await userEvent.tab(); // blur commits
    expect(onChange).toHaveBeenLastCalledWith('#FF8800');
  });
});
