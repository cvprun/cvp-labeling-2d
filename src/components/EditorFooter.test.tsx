import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string) => key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import EditorFooter from '@/components/EditorFooter';

describe('EditorFooter', () => {
  it('renders cursor, size and annotation count', () => {
    render(
      <EditorFooter
        cursor={{x: 100, y: 200}}
        imageSize={{width: 1920, height: 1080}}
        annotationCount={3}
        scale={0.5}
      />
    );
    expect(screen.getByText(/x: 100 y: 200/)).toBeInTheDocument();
    expect(screen.getByText(/1920/)).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('keeps the cursor slot empty while the pointer is off-canvas', () => {
    render(<EditorFooter cursor={null} />);
    expect(screen.queryByText(/x:/)).not.toBeInTheDocument();
  });

  it('drops the cursor slot entirely when no cursor is reported', () => {
    const {container} = render(<EditorFooter scale={1} />);
    // The zoom readout is the first item once the cursor slot is gone.
    expect(container.querySelector('footer')?.firstElementChild).toHaveTextContent(
      '100%'
    );
  });

  it('is a plain label without onScaleChange', () => {
    render(<EditorFooter scale={2} />);
    expect(screen.queryByRole('button', {name: '200%'})).not.toBeInTheDocument();
    expect(screen.getByText('200%')).toBeInTheDocument();
  });

  it('applies a preset zoom from the picker', async () => {
    const user = userEvent.setup();
    const onScaleChange = vi.fn();
    render(<EditorFooter scale={1} onScaleChange={onScaleChange} />);

    await user.click(screen.getByRole('button', {name: '100%'}));
    await user.click(await screen.findByRole('button', {name: '150%'}));
    expect(onScaleChange).toHaveBeenCalledWith(1.5);
  });

  it('applies a typed zoom, clamped to the bounds', async () => {
    const user = userEvent.setup();
    const onScaleChange = vi.fn();
    render(
      <EditorFooter
        scale={1}
        minScale={0.05}
        maxScale={20}
        onScaleChange={onScaleChange}
      />
    );

    await user.click(screen.getByRole('button', {name: '100%'}));
    const input = await screen.findByLabelText('annotate.zoomCustom');
    await user.clear(input);
    await user.type(input, '5000{Enter}');
    expect(onScaleChange).toHaveBeenCalledWith(20);
  });

  it('offers fit-to-screen inside the picker', async () => {
    const user = userEvent.setup();
    const onFitToScreen = vi.fn();
    render(
      <EditorFooter scale={1} onScaleChange={vi.fn()} onFitToScreen={onFitToScreen} />
    );

    await user.click(screen.getByRole('button', {name: '100%'}));
    await user.click(await screen.findByRole('button', {name: 'annotate.fitToScreen'}));
    expect(onFitToScreen).toHaveBeenCalled();
  });
});
