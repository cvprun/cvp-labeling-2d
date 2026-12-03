import type {ReactElement} from 'react';

import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string) => key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import EditorHeader from '@/components/EditorHeader';
import {createFakeHost, renderWithHost} from '@/host/testing';
import type {Sample} from '@/types/dataset';

// 썸네일은 인증이 필요한 주소라 host 가 blob URL 로 받아 준다 — 그 자리를 대신한다.
const HOST = createFakeHost({
  useSampleThumbnailUrl: sample => (sample ? 'blob:thumb' : null),
});

function render(ui: ReactElement) {
  return renderWithHost(ui, HOST);
}

function sampleOf(index: number, overrides: Partial<Sample> = {}): Sample {
  return {
    id: `s${index}`,
    dataset_id: 'ds1',
    name: `frame_${String(index).padStart(3, '0')}.jpg`,
    sample_type: 'image',
    storage_key: `k${index}`,
    mime_type: 'image/jpeg',
    file_size: 1,
    width: 640,
    height: 480,
    duration: null,
    frame_count: null,
    metadata: {},
    status: 'unlabeled',
    created_by: null,
    created_at: '2026-10-21T00:00:00Z',
    updated_at: '2026-10-21T00:00:00Z',
    ...overrides,
  };
}

describe('EditorHeader', () => {
  it('renders title and position', () => {
    render(<EditorHeader title="foo.jpg" position="1 / 10" />);
    expect(screen.getByText('foo.jpg')).toBeInTheDocument();
    expect(screen.getByText('1 / 10')).toBeInTheDocument();
  });

  it('disables save when state is clean', () => {
    render(<EditorHeader saveState="clean" />);
    const saveBtn = screen.getByRole('button', {name: /annotate\.save/});
    expect(saveBtn).toBeDisabled();
  });

  it('fires onSave when save clicked and state is dirty', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<EditorHeader saveState="dirty" onSave={onSave} />);
    const saveBtn = screen.getByRole('button', {name: /annotate\.unsavedChanges/});
    await user.click(saveBtn);
    expect(onSave).toHaveBeenCalled();
  });

  it('fires onBack when back clicked, and hides the button without a handler', async () => {
    const user = userEvent.setup();
    const {unmount} = render(<EditorHeader />);
    expect(screen.queryByRole('button', {name: 'annotate.back'})).toBeNull();
    unmount();

    const onBack = vi.fn();
    render(<EditorHeader onBack={onBack} />);
    await user.click(screen.getByRole('button', {name: 'annotate.back'}));
    expect(onBack).toHaveBeenCalled();
  });

  it('disables navigation when hasPrevious/hasNext false', () => {
    render(<EditorHeader hasPrevious={false} hasNext={false} />);
    expect(
      screen.getByRole('button', {name: 'annotate.navigation.previous'})
    ).toBeDisabled();
    expect(
      screen.getByRole('button', {name: 'annotate.navigation.next'})
    ).toBeDisabled();
  });

  it('상태는 네 아이콘 라디오 묶음으로 보이고 누르면 바뀐다', async () => {
    const user = userEvent.setup();
    const onStatusChange = vi.fn();
    render(<EditorHeader status="in_progress" onStatusChange={onStatusChange} />);
    const group = screen.getByRole('radiogroup', {name: 'sampleGallery.tableStatus'});
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.getByRole('radio', {checked: true})).toHaveAccessibleName(
      'sampleGallery.status_in_progress'
    );
    await user.click(
      screen.getByRole('radio', {name: 'sampleGallery.status_reviewed'})
    );
    expect(onStatusChange).toHaveBeenCalledWith('reviewed');
  });

  it('샘플 목록이 있으면 위치 단추에 현재 샘플의 썸네일과 파일 이름을 함께 보인다', async () => {
    const user = userEvent.setup();
    const samples = [sampleOf(1), sampleOf(2), sampleOf(3)];
    const onSelectSample = vi.fn();
    render(
      <EditorHeader
        samples={samples}
        currentIndex={1}
        datasetId="ds1"
        position="2 / 3"
        onSelectSample={onSelectSample}
      />
    );
    const trigger = screen.getByRole('button', {name: /frame_002\.jpg/});
    expect(trigger).toHaveTextContent('2 / 3');
    expect(trigger.querySelector('img')).toHaveAttribute('src', 'blob:thumb');

    await user.click(trigger);
    await user.click(await screen.findByRole('button', {name: /frame_003\.jpg/}));
    expect(onSelectSample).toHaveBeenCalledWith('s3');
  });
});
