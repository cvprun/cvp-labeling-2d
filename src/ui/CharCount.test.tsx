import {render, screen} from '@testing-library/react';
import {describe, it, expect} from 'vitest';

import CharCount from '@/ui/CharCount';

describe('CharCount', () => {
  it('shows the current length against the maximum', () => {
    render(<CharCount value="My Project" max={256} />);

    expect(screen.getByText('10/256')).toBeInTheDocument();
  });

  it('treats a missing value as empty', () => {
    render(<CharCount max={64} />);

    expect(screen.getByText('0/64')).toBeInTheDocument();
  });

  it('counts characters the way postgres does, not the way UTF-16 does', () => {
    // 이모지는 UTF-16 2단위라 String.length는 6을 준다. char_length()가 상한을
    // 정하므로 그쪽에 맞춰야 힌트가 상한을 앞당겨 보이지 않는다.
    render(<CharCount value="🙂🙂🙂" max={64} />);

    expect(screen.getByText('3/64')).toBeInTheDocument();
  });

  it('exposes an id so an input can point at it with aria-describedby', () => {
    render(<CharCount id="name-count" value="ab" max={64} />);

    expect(screen.getByText('2/64')).toHaveAttribute('id', 'name-count');
  });
});
