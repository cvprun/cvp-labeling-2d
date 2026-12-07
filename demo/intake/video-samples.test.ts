import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {isLabelFile, sampleFiles} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';

const SAMPLES_DIR = join(__dirname, '..', '..', 'public', 'samples');
/** 동영상 샘플은 6초 · 30 fps 다(`scripts/video-samples.mjs`). */
const FRAMES = 180;
/** 카드는 한 줄에 세 장이다(`SamplePicker`). */
const ROW = 3;

interface Label {
  class_name: string;
  geometry_type: string;
  geometry: {exterior?: unknown[]; nodes?: unknown[]};
  frame_index?: unknown;
  track_id?: unknown;
}

const isVideo = (path: string) => /\.(mp4|webm|mov)$/i.test(path);

function labelsOf(files: readonly string[]): Label[] {
  return files.filter(isLabelFile).flatMap(
    path =>
      (
        JSON.parse(readFileSync(join(SAMPLES_DIR, path), 'utf8')) as {
          annotations: Label[];
        }
      ).annotations
  );
}

const kindsOf = (files: readonly string[]) => [
  ...new Set(labelsOf(files).map(label => label.geometry_type)),
];

const VIDEO_SETS = DEMO_SAMPLES.filter(set => sampleFiles(set).some(isVideo));

describe('video demo samples', () => {
  it('fill the second row with one video per label kind, in the order of the first row', () => {
    const rows = [DEMO_SAMPLES.slice(0, ROW), DEMO_SAMPLES.slice(ROW)];
    expect(rows[0].every(set => !sampleFiles(set).some(isVideo))).toBe(true);
    expect(rows[1]).toEqual(VIDEO_SETS);
    expect(VIDEO_SETS.map(set => sampleFiles(set).length)).toEqual([1, 1, 1]);
    const kinds = rows.map(row => row.map(set => kindsOf(set.files)));
    expect(kinds[1]).toEqual([['rectangle'], ['polygon'], ['keypoints']]);
    expect(kinds[1]).toEqual(kinds[0]);
  });

  it.each(VIDEO_SETS.map(set => [set.id, set] as const))(
    '%s labels tracks of keyframes inside the video',
    (_id, set) => {
      const tracks = new Map<string, Label[]>();
      for (const label of labelsOf(set.files)) {
        expect(typeof label.track_id).toBe('string');
        const track = tracks.get(label.track_id as string) ?? [];
        track.push(label);
        tracks.set(label.track_id as string, track);
      }
      expect(tracks.size).toBeGreaterThan(0);

      for (const track of tracks.values()) {
        const frames = track.map(label => label.frame_index as number);
        // 키프레임이 둘 넘어야 편집기가 그 사이를 잇는다. 프레임은 겹치지 않고 동영상 안에 있다.
        expect(frames.length).toBeGreaterThan(1);
        expect(frames.every(frame => Number.isInteger(frame))).toBe(true);
        expect(frames).toEqual([...new Set(frames)].sort((a, b) => a - b));
        expect(frames[0]).toBeGreaterThanOrEqual(0);
        expect(frames.at(-1)).toBeLessThan(FRAMES);
        expect(new Set(track.map(label => label.class_name)).size).toBe(1);
        // 폴리곤 · 키포인트는 점의 수가 같아야 편집기가 키프레임 사이를 잇는다.
        const points = track.map(
          label => (label.geometry.exterior ?? label.geometry.nodes)?.length
        );
        expect(new Set(points).size).toBe(1);
      }
      // 여는 첫 프레임에 라벨이 보인다.
      const starts = [...tracks.values()].map(track => track[0].frame_index);
      expect(starts).toContain(0);
    }
  );
});
