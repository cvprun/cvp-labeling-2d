import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string) => key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import SampleStatusGroup from '@/components/SampleStatusGroup';

describe('SampleStatusGroup', () => {
  it('네 상태를 작업 순서대로 라디오로 그리고 현재 상태만 고른 표시를 한다', () => {
    render(<SampleStatusGroup value="in_progress" onChange={() => {}} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map(r => r.getAttribute('aria-label'))).toEqual([
      'sampleGallery.status_unlabeled',
      'sampleGallery.status_in_progress',
      'sampleGallery.status_labeled',
      'sampleGallery.status_reviewed',
    ]);
    expect(screen.getByRole('radio', {checked: true})).toHaveAccessibleName(
      'sampleGallery.status_in_progress'
    );
  });

  it('다른 상태를 누르면 그 상태로 바꾼다', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SampleStatusGroup value="unlabeled" onChange={onChange} />);
    await user.click(screen.getByRole('radio', {name: 'sampleGallery.status_labeled'}));
    expect(onChange).toHaveBeenCalledWith('labeled');
  });

  it('화살표 키로 옆 상태로 옮기면 그 자리에서 바뀐다', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SampleStatusGroup value="labeled" onChange={onChange} />);
    // 직접 부르는 focus() 는 userEvent 가 아니라 act 밖이다 — 라디오의 툴팁(Radix)이
    // 포커스에 열리며 상태를 바꾸므로 act 로 감싼다.
    act(() =>
      screen.getByRole('radio', {name: 'sampleGallery.status_labeled'}).focus()
    );
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('reviewed');
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith('labeled');
    await user.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith('unlabeled');
  });
});
