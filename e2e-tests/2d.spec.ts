import {readFileSync, writeFileSync} from 'node:fs';

import type {Page} from '@playwright/test';

import {dropFiles, fixture} from './files';
import {expect, test} from './fixtures';

interface Cvp {
  classes: {name: string; geometry_type: string; settings: Record<string, unknown>}[];
  samples: {name: string; sample_type: string; width: number; height: number}[];
  annotations: {
    sample_name: string;
    class_name: string;
    geometry_type: string;
    geometry: {x: number; y: number; width: number; height: number};
    frame_index: number | null;
    track_id: string | null;
  }[];
}

const editor = (page: Page) => page.getByTestId('annotate-root');
const objectCount = (page: Page) => page.getByText(/^\d+ 오브젝트$/);

/** 맞는 클래스가 없는 도구를 누르면 뜨는 빠른 만들기 창에서 클래스를 만든다. */
async function createClassFromTool(page: Page, tool: string, name: string) {
  await page.getByRole('button', {name: tool}).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#class-name').fill(name);
  await dialog.getByRole('button', {name: '저장', exact: true}).click();
  await expect(dialog).toBeHidden();
}

/** 캔버스 위를 비율로 끈다. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], {
    steps: 8,
  });
  await page.mouse.up();
}

/** 바닥줄의 저장 시각(`오후 3:04:05 저장됨`). 머리줄의 저장 단추도 "저장됨" 이라 시각으로 가린다. */
async function save(page: Page) {
  await page.keyboard.press('Control+s');
  await expect(page.getByText(/\d+:\d{2}:\d{2}.*저장됨$/)).toBeVisible();
}

/** 원본을 다 읽어 그릴 수 있을 때까지 기다린다(바닥줄에 크기가 뜬다). */
async function waitForMedia(page: Page, size: string) {
  await expect(page.getByText(size, {exact: true})).toBeVisible();
}

async function exportAll(page: Page): Promise<Cvp> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: '모두 내보내기'}).click();
  return JSON.parse(readFileSync(await (await download).path(), 'utf8')) as Cvp;
}

test('labels a dropped image, moves between images and resumes from the export', async ({
  page,
}) => {
  await page.goto('/');
  await dropFiles(page, [fixture('street.png'), fixture('bars.png')]);
  await expect(editor(page)).toBeVisible();
  await expect(page.getByText('샘플 2개를 더했습니다.')).toBeVisible();
  await waitForMedia(page, '640 × 480');

  await createClassFromTool(page, '사각형 (R)', 'car');
  await drag(page, [0.3, 0.3], [0.5, 0.55]);
  await expect(objectCount(page)).toHaveText('1 오브젝트');
  await save(page);

  // 이미지 둘 사이를 오간다. 돌아오면 라벨이 그대로다.
  const sample = page.getByRole('combobox', {name: '샘플'});
  await page.keyboard.press('PageDown');
  await expect(sample.locator('option:checked')).toHaveText('bars.png');
  await expect(objectCount(page)).toHaveText('0 오브젝트');
  await page.keyboard.press('PageUp');
  await expect(sample.locator('option:checked')).toHaveText('street.png');
  await expect(objectCount(page)).toHaveText('1 오브젝트');

  const cvp = await exportAll(page);
  expect(cvp.samples).toEqual([
    expect.objectContaining({
      name: 'street.png',
      sample_type: 'image',
      width: 640,
      height: 480,
    }),
    expect.objectContaining({
      name: 'bars.png',
      sample_type: 'image',
      width: 640,
      height: 480,
    }),
  ]);
  expect(cvp.classes).toEqual([
    expect.objectContaining({name: 'car', geometry_type: 'rectangle'}),
  ]);
  expect(cvp.annotations).toHaveLength(1);
  const [rect] = cvp.annotations;
  expect(rect).toMatchObject({
    sample_name: 'street.png',
    class_name: 'car',
    geometry_type: 'rectangle',
  });
  expect(rect.geometry.width).toBeGreaterThan(50);
  expect(rect.geometry.height).toBeGreaterThan(50);

  // 새로 고치면 사라진다. 내보낸 파일을 원본보다 먼저 놓아도 이어서 작업한다.
  await page.reload();
  await expect(page.getByText(/끌어다 놓으면/)).toBeVisible();
  const exported = test.info().outputPath('cvp.json');
  writeFileSync(exported, JSON.stringify(cvp));
  await page
    .getByTestId('file-input')
    .setInputFiles([exported, fixture('street.png'), fixture('bars.png')]);
  await expect(page.getByText('라벨 1개를 불러왔습니다.')).toBeVisible();
  await expect(objectCount(page)).toHaveText('1 오브젝트');
  const again = await exportAll(page);
  expect(again.annotations.map(a => a.geometry)).toEqual([rect.geometry]);
});

test('labels a video frame and exports its frame index', async ({page}) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(fixture('clip.mp4'));
  await expect(page.getByTestId('timeline-lane')).toBeVisible();
  // 2초 · 30 fps → 마지막 프레임 번호 59.
  await expect(page.getByText(/^\/\s*59$/)).toBeVisible();
  await waitForMedia(page, '320 × 240');

  const frame = page.locator('input[type="number"]').first();
  await frame.fill('30');
  await frame.press('Enter');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await createClassFromTool(page, '사각형 (R)', 'ball');
  await drag(page, [0.3, 0.3], [0.5, 0.5]);
  await save(page);

  const cvp = await exportAll(page);
  expect(cvp.samples).toEqual([
    expect.objectContaining({
      name: 'clip.mp4',
      sample_type: 'video',
      width: 320,
      height: 240,
    }),
  ]);
  expect(cvp.annotations).toEqual([
    expect.objectContaining({
      sample_name: 'clip.mp4',
      geometry_type: 'rectangle',
      frame_index: 30,
    }),
  ]);
});

test('skips unknown, unreadable and repeated files', async ({page}) => {
  await page.goto('/');
  await dropFiles(page, [
    fixture('scan.tiff'),
    fixture('broken.png'),
    fixture('bars.png'),
  ]);
  await expect(editor(page)).toBeVisible();
  await expect(page.getByText(/파일 2개를 열지 못했습니다/)).toContainText(
    'scan.tiff (모르는 형식)'
  );
  await expect(page.getByText(/파일 2개를 열지 못했습니다/)).toContainText(
    'broken.png (읽기 실패)'
  );
  await dropFiles(page, [fixture('bars.png')]);
  await expect(page.getByText('같은 이름의 샘플 1개는 건너뛰었습니다.')).toBeVisible();
});

test('goes back to the sample list and opens another sample', async ({page}) => {
  await page.goto('/');
  await page
    .getByTestId('file-input')
    .setInputFiles([fixture('street.png'), fixture('clip.mp4')]);
  await expect(editor(page)).toBeVisible();
  await page.getByRole('button', {name: '샘플 목록으로 돌아가기'}).click();
  const list = page.getByRole('region', {name: '샘플 목록'});
  await expect(list.getByRole('button')).toHaveCount(2);
  await list.getByRole('button', {name: /clip\.mp4/}).click();
  await expect(page.getByTestId('timeline-lane')).toBeVisible();
});

test('hides server features and switches language and theme', async ({page}) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(fixture('street.png'));
  await expect(editor(page)).toBeVisible();

  // 이슈 · 태그 · 작업 상태 묶음이 없다.
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('button', {name: /코멘트/})).toHaveCount(0);
  await expect(page.getByRole('radiogroup')).toHaveCount(0);
  // 키포인트 클래스는 내장 프리셋에서 고르고, 프리셋 관리 링크는 없다.
  await page.getByRole('button', {name: '키포인트 (K)'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('스켈레톤 프리셋 편집')).toHaveCount(0);
  await dialog.locator('#class-skeleton-preset').click();
  await expect(page.getByRole('option', {name: 'COCO', exact: true})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('combobox', {name: '언어'}).click();
  await page.getByRole('option', {name: 'English'}).click();
  await expect(page.getByRole('button', {name: 'Export all'})).toBeVisible();
  await expect(page.getByRole('tab', {name: 'Objects'})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('combobox', {name: 'Theme'}).click();
  await page.getByRole('option', {name: 'Dark'}).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('opens a demo sample from the empty state', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('link', {name: 'CVP 홈페이지'})).toHaveAttribute(
    'href',
    'https://www.cvp.run'
  );
  await page.getByRole('button', {name: /^COCO8 /}).click();
  await waitForMedia(page, '640 × 480');
  // 첫 항목은 샘플 목록이고 그 뒤가 사진 8장이다.
  await expect(
    page.getByRole('combobox', {name: '샘플'}).getByRole('option')
  ).toHaveCount(9);
  await expect(page.getByText('샘플 8개를 더했습니다.')).toBeVisible();
  // 원본의 물체 상자가 함께 붙는다. 첫 사진(000000000009.jpg)에는 8개가 있다.
  await expect(page.getByText('라벨 30개를 불러왔습니다.')).toBeVisible();
  await expect(objectCount(page)).toHaveText('8 오브젝트');
});

test('opens COCO8-seg with its polygons', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: /COCO8-seg/}).click();
  await waitForMedia(page, '640 × 480');
  await expect(page.getByText('라벨 30개를 불러왔습니다.')).toBeVisible();
  await expect(objectCount(page)).toHaveText('8 오브젝트');
  const cvp = await exportAll(page);
  expect(cvp.annotations.filter(a => a.geometry_type === 'polygon')).toHaveLength(30);
});

test('opens COCO8-pose with its COCO keypoints', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: /COCO8-pose/}).click();
  await waitForMedia(page, '481 × 640');
  await expect(page.getByText('라벨 21개를 불러왔습니다.')).toBeVisible();
  await expect(objectCount(page)).toHaveText('1 오브젝트');
  // 키포인트 클래스는 COCO 사람 뼈대(17점)를 가지고, 내보내면 21개가 모두 키포인트다.
  const cvp = await exportAll(page);
  const person = cvp.classes.find(c => c.name === 'person');
  expect(person?.geometry_type).toBe('keypoints');
  expect((person?.settings.skeleton as {nodes: string[]}).nodes).toHaveLength(17);
  expect(cvp.annotations.filter(a => a.geometry_type === 'keypoints')).toHaveLength(21);
});

/**
 * 동영상 샘플을 열고 그 라벨을 내보낸다. 동영상은 6초 · 30 fps 라 마지막 프레임 번호가 179 이고, 타임라인의
 * 키프레임 수는 라벨 수와 같다.
 */
async function openVideoSample(page: Page, card: RegExp, labels: number) {
  await page.goto('/');
  await page.getByRole('button', {name: card}).click();
  const lane = page.getByTestId('timeline-lane');
  await expect(lane).toBeVisible();
  await expect(page.getByText(/^\/\s*179$/)).toBeVisible();
  await waitForMedia(page, '640 × 360');
  await expect(page.getByText('샘플 1개를 더했습니다.')).toBeVisible();
  await expect(page.getByText(`라벨 ${labels}개를 불러왔습니다.`)).toBeVisible();
  await expect(lane.getByRole('button')).toHaveCount(labels);
  const cvp = await exportAll(page);
  expect(cvp.samples).toEqual([
    expect.objectContaining({sample_type: 'video', width: 640, height: 360}),
  ]);
  expect(cvp.annotations).toHaveLength(labels);
  expect(cvp.annotations.every(a => Number.isInteger(a.frame_index))).toBe(true);
  return cvp;
}

const trackCount = (cvp: Cvp) => new Set(cvp.annotations.map(a => a.track_id)).size;

test('opens the Traffic video with its box tracks', async ({page}) => {
  const cvp = await openVideoSample(page, /^Traffic /, 93);
  expect(cvp.annotations.every(a => a.geometry_type === 'rectangle')).toBe(true);
  expect(trackCount(cvp)).toBe(6);
  expect(cvp.classes.map(c => c.name)).toEqual(['car']);
});

test('opens the Ponies-seg video with its polygon tracks', async ({page}) => {
  const cvp = await openVideoSample(page, /^Ponies-seg /, 160);
  expect(cvp.annotations.every(a => a.geometry_type === 'polygon')).toBe(true);
  expect(trackCount(cvp)).toBe(2);
  expect(cvp.classes.map(c => c.name)).toEqual(['horse']);
});

test('opens the Workout-pose video with its keypoint tracks', async ({page}) => {
  const cvp = await openVideoSample(page, /^Workout-pose /, 179);
  expect(cvp.annotations.every(a => a.geometry_type === 'keypoints')).toBe(true);
  expect(trackCount(cvp)).toBe(1);
  const [person] = cvp.classes;
  expect(person).toMatchObject({name: 'person', geometry_type: 'keypoints'});
  expect((person.settings.skeleton as {nodes: string[]}).nodes).toHaveLength(17);
});

test('asks before leaving with unexported work', async ({page}) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(fixture('street.png'));
  await waitForMedia(page, '640 × 480');
  await createClassFromTool(page, '점 (P)', 'dot');
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await save(page);

  const dialog = page.waitForEvent('dialog');
  await page.close({runBeforeUnload: true});
  const shown = await dialog;
  expect(shown.type()).toBe('beforeunload');
  await shown.accept();
});
