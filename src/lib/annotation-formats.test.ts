import {describe, expect, it} from 'vitest';

import type {ClassDef, Sample} from '@/types/dataset';

import {buildFormatPreview, previewFormatsFor} from '@/lib/annotation-formats';

import type {ReplaceAnnotationsItem} from '@/types/annotation';

const sample: Pick<Sample, 'name' | 'sample_type' | 'dataset_id' | 'width' | 'height'> =
  {
    name: 'clip.mp4',
    sample_type: 'video',
    dataset_id: 'd1',
    width: 1280,
    height: 720,
  };

const classes: Pick<ClassDef, 'id' | 'name' | 'color' | 'geometry_type'>[] = [
  {id: 'c1', name: 'person', color: '#f00', geometry_type: 'rectangle'},
];

function rect(
  frameIndex: number,
  trackId: string | null,
  x = 10
): ReplaceAnnotationsItem {
  return {
    classId: 'c1',
    geometryType: 'rectangle',
    geometry: {x, y: 20, width: 100, height: 50},
    frameIndex,
    trackId,
  };
}

describe('previewFormatsFor', () => {
  it('offers only CVP and track formats for video', () => {
    expect(previewFormatsFor('video')).toEqual(['cvp', 'cvat', 'mot']);
  });

  it('keeps 2D-only formats for images and CVP only elsewhere', () => {
    expect(previewFormatsFor('image')).not.toContain('cvat');
    expect(previewFormatsFor('audio')).toEqual(['cvp']);
  });
});

describe('buildFormatPreview cvat', () => {
  it('emits one track per trackId with keyframes and a closing outside marker', () => {
    const items = [rect(0, 't1', 10), rect(5, 't1', 60), rect(2, null, 30)];
    const preview = buildFormatPreview('cvat', sample, classes, items);

    expect(preview.lang).toBe('xml');
    expect(preview.downloadName).toBe('clip.cvat.xml');
    expect(preview.content).toContain('<name>clip</name>');
    expect(preview.content).toContain('<size>6</size>');
    expect((preview.content.match(/<track /g) ?? []).length).toBe(2);
    expect(preview.content).toContain(
      '<box frame="0" keyframe="1" outside="0" occluded="0" xtl="10" ytl="20" xbr="110" ybr="70">'
    );
    // Track t1 closes one frame past its last keyframe.
    expect(preview.content).toContain('frame="6" keyframe="1" outside="1"');
    expect(preview.content).toContain('label="person"');
  });
});

describe('buildFormatPreview mot', () => {
  it('emits 1-indexed frame,id,bbox rows sorted by frame then id', () => {
    const items = [rect(5, 't1', 60), rect(0, 't1', 10), rect(2, null, 30)];
    const preview = buildFormatPreview('mot', sample, classes, items);

    expect(preview.lang).toBe('text');
    expect(preview.downloadName).toBe('clip.gt.txt');
    expect(preview.content).toContain('# MOTChallenge gt.txt columns:');
    const dataLines = preview.content
      .split('\n')
      .filter(l => l !== '' && !l.startsWith('#'));
    expect(dataLines).toEqual([
      '1,1,10,20,100,50,1,-1,-1,-1',
      '3,2,30,20,100,50,1,-1,-1,-1',
      '6,1,60,20,100,50,1,-1,-1,-1',
    ]);
  });

  it('reduces polygons to their bounding box', () => {
    const items: ReplaceAnnotationsItem[] = [
      {
        classId: 'c1',
        geometryType: 'polygon',
        geometry: {
          exterior: [
            [10, 10],
            [40, 10],
            [40, 30],
          ],
        },
        frameIndex: 0,
        trackId: null,
      },
    ];
    const preview = buildFormatPreview('mot', sample, classes, items);
    const dataLines = preview.content
      .split('\n')
      .filter(l => l !== '' && !l.startsWith('#'));
    expect(dataLines).toEqual(['1,1,10,10,30,20,1,-1,-1,-1']);
  });
});
