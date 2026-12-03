import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';

import Hint from '@/ui/Hint';

describe('Hint', () => {
  it('hover 하면 말풍선이 나타난다', async () => {
    const user = userEvent.setup();
    render(
      <Hint label="삭제" delayDuration={0}>
        <button type="button" aria-label="삭제">
          x
        </button>
      </Hint>
    );

    await user.hover(screen.getByRole('button', {name: '삭제'}));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('삭제');
  });

  it('감싸도 DOM 부모-자식 관계가 그대로다', () => {
    const {container} = render(
      <ul>
        <Hint label="행">
          <li data-testid="row">행</li>
        </Hint>
      </ul>
    );

    expect(container.querySelector('ul > li')).toBe(screen.getByTestId('row'));
  });

  it('문구가 없으면 children 을 그대로 그린다', () => {
    render(
      <Hint label={undefined}>
        <button type="button">그대로</button>
      </Hint>
    );

    expect(screen.getByRole('button', {name: '그대로'})).toBeInTheDocument();
  });

  it('빈 문자열도 툴팁 없이 통과시킨다', async () => {
    const user = userEvent.setup();
    render(
      <Hint label="">
        <button type="button">그대로</button>
      </Hint>
    );

    await user.hover(screen.getByRole('button', {name: '그대로'}));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
