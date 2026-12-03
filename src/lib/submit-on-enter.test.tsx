import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {submitOnEnter, submitOnModEnter} from '@/lib/submit-on-enter';

describe('submitOnEnter', () => {
  it('submits on a plain Enter', () => {
    const onSubmit = vi.fn();
    render(
      <input aria-label="name" onKeyDown={event => submitOnEnter(event, onSubmit)} />
    );

    fireEvent.keyDown(screen.getByLabelText('name'), {key: 'Enter'});

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('ignores an Enter that is confirming an IME composition', () => {
    // 한글을 치는 도중의 Enter 는 글자를 확정하는 키다. 이것으로 제출하면 마지막
    // 글자가 빠진 채로 폼이 제출된다.
    const onSubmit = vi.fn();
    render(
      <input aria-label="name" onKeyDown={event => submitOnEnter(event, onSubmit)} />
    );
    const input = screen.getByLabelText('name');

    fireEvent.keyDown(input, {key: 'Enter', isComposing: true});
    // isComposing 을 지우고 keyCode 만 229 로 남기는 엔진도 있다.
    fireEvent.keyDown(input, {key: 'Enter', keyCode: 229});

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ignores Enter with Shift or Alt held', () => {
    const onSubmit = vi.fn();
    render(
      <input aria-label="name" onKeyDown={event => submitOnEnter(event, onSubmit)} />
    );
    const input = screen.getByLabelText('name');

    fireEvent.keyDown(input, {key: 'Enter', shiftKey: true});
    fireEvent.keyDown(input, {key: 'Enter', altKey: true});

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does nothing while the form cannot be submitted', () => {
    const onSubmit = vi.fn();
    render(
      <input
        aria-label="name"
        onKeyDown={event => submitOnEnter(event, onSubmit, {disabled: true})}
      />
    );

    fireEvent.keyDown(screen.getByLabelText('name'), {key: 'Enter'});

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('leaves other keys alone', () => {
    const onSubmit = vi.fn();
    render(
      <input aria-label="name" onKeyDown={event => submitOnEnter(event, onSubmit)} />
    );

    fireEvent.keyDown(screen.getByLabelText('name'), {key: 'a'});

    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('submitOnModEnter', () => {
  it('submits on Ctrl+Enter and on ⌘+Enter', () => {
    const onSubmit = vi.fn();
    render(
      <textarea
        aria-label="desc"
        onKeyDown={event => submitOnModEnter(event, onSubmit)}
      />
    );
    const textarea = screen.getByLabelText('desc');

    fireEvent.keyDown(textarea, {key: 'Enter', ctrlKey: true});
    fireEvent.keyDown(textarea, {key: 'Enter', metaKey: true});

    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('leaves a plain Enter as a line break', () => {
    const onSubmit = vi.fn();
    render(
      <textarea
        aria-label="desc"
        onKeyDown={event => submitOnModEnter(event, onSubmit)}
      />
    );

    fireEvent.keyDown(screen.getByLabelText('desc'), {key: 'Enter'});

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ignores an Enter that is confirming an IME composition', () => {
    const onSubmit = vi.fn();
    render(
      <textarea
        aria-label="desc"
        onKeyDown={event => submitOnModEnter(event, onSubmit)}
      />
    );

    fireEvent.keyDown(screen.getByLabelText('desc'), {
      key: 'Enter',
      ctrlKey: true,
      isComposing: true,
    });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does nothing while the form cannot be submitted', () => {
    const onSubmit = vi.fn();
    render(
      <textarea
        aria-label="desc"
        onKeyDown={event => submitOnModEnter(event, onSubmit, {disabled: true})}
      />
    );

    fireEvent.keyDown(screen.getByLabelText('desc'), {key: 'Enter', ctrlKey: true});

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
