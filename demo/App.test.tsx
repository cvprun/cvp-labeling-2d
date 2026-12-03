import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import App from '~/App';

describe('App', () => {
  it('shows the drop hint when no file is open', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', {name: '이미지 · 동영상 라벨링'})
    ).toBeInTheDocument();
    expect(screen.getByText(/끌어다 놓으면/)).toBeInTheDocument();
  });
});
