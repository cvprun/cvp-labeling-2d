import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import App from '~/App';
import {setTheme} from '~/chrome/theme';
import {clearAll} from '~/host/actions';
import {demoStore} from '~/host/store';
import {i18n} from '~/i18n';

// 파일 읽기(이미지 · Parquet 풀기)는 jsdom 에서 돌지 않는다. 받은 파일이 읽기로 넘어가는지만 본다.
const ingestFiles = vi.hoisted(() => vi.fn());
vi.mock('~/intake/ingest', () => ({ingestFiles}));

afterEach(() => {
  clearAll(demoStore);
  vi.unstubAllGlobals();
  setTheme('system');
  void i18n.changeLanguage('ko');
});

describe('App', () => {
  it('shows the drop hint when no file is open', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', {name: '이미지 · 동영상 라벨링'})
    ).toBeInTheDocument();
    expect(screen.getByText(/끌어다 놓으면/)).toBeInTheDocument();
  });

  it('links the CVP logo and the repository', () => {
    render(<App />);
    expect(screen.getByRole('link', {name: 'CVP 홈페이지'})).toHaveAttribute(
      'href',
      'https://www.cvp.run'
    );
    expect(screen.getByRole('link', {name: 'GitHub 저장소'})).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/github\.com\/cvprun\//)
    );
  });

  it('switches the language and the theme from the icon menus', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('combobox', {name: '테마'}));
    await user.click(screen.getByRole('option', {name: '어둡게'}));
    expect(document.documentElement).toHaveClass('dark');

    await user.click(screen.getByRole('combobox', {name: '언어'}));
    await user.click(screen.getByRole('option', {name: 'English'}));
    expect(await screen.findByRole('combobox', {name: 'Language'})).toBeInTheDocument();
  });

  it('hands a demo sample picked from the empty state to the file intake', async () => {
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve({
        ok: true,
        status: 200,
        url,
        blob: () => Promise.resolve(new Blob(['x'])),
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    ingestFiles.mockResolvedValue({added: 0, duplicates: [], skipped: [], cvp: null});
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', {name: /COCO8-pose/}));

    await waitFor(() => expect(ingestFiles).toHaveBeenCalledTimes(1));
    const files = ingestFiles.mock.calls[0][1] as File[];
    expect(files.map(f => f.name)).toEqual([
      '000000000036.jpg',
      '000000000049.jpg',
      '000000000077.jpg',
      '000000000086.jpg',
      '000000000110.jpg',
      '000000000113.jpg',
      '000000000136.jpg',
      '000000000151.jpg',
      'coco8-pose.cvp.json',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(9);
  });

  it('tells when a demo sample cannot be fetched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ok: false, status: 404}))
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', {name: /COCO8-pose/}));
    expect(
      await screen.findByText('COCO8-pose 샘플을 열지 못했습니다.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /COCO8-pose/})).toBeEnabled();
  });
});
