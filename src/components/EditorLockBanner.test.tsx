import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

import EditorLockBanner from '@/components/EditorLockBanner';

describe('EditorLockBanner', () => {
  it('잠긴 데이터셋이면 저장할 수 없다고 알린다', () => {
    render(<EditorLockBanner reason="manual" />);
    expect(screen.getByRole('status')).toHaveTextContent('datasetLock.editorLocked');
  });

  it('가져오는 중이면 그 까닭을 알린다', () => {
    render(<EditorLockBanner reason="importing" />);
    expect(screen.getByRole('status')).toHaveTextContent('datasetLock.editorImporting');
  });

  it('잠기지 않았으면 그리지 않는다', () => {
    const {container} = render(<EditorLockBanner reason={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
