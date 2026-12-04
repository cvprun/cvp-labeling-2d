import {readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {isLabelFile} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';

const SAMPLES_DIR = join(__dirname, '..', '..', 'public', 'samples');

describe('demo samples', () => {
  it.each(DEMO_SAMPLES.map(set => [set.id, set] as const))(
    '%s lists files that exist with the stated size',
    (_id, set) => {
      const bytes = set.files.reduce(
        (sum, path) => sum + statSync(join(SAMPLES_DIR, path)).size,
        0
      );
      expect(bytes).toBe(set.bytes);
      expect(statSync(join(SAMPLES_DIR, set.thumb)).isFile()).toBe(true);
    }
  );

  it.each(DEMO_SAMPLES.map(set => [set.id, set] as const))(
    '%s states the label count and labels only its own files',
    (_id, set) => {
      const names = new Set(
        set.files.filter(path => !isLabelFile(path)).map(path => path.split('/').pop())
      );
      const manifests = set.files.filter(isLabelFile).map(
        path =>
          JSON.parse(readFileSync(join(SAMPLES_DIR, path), 'utf8')) as {
            annotations: {sample_name: string}[];
          }
      );
      const annotations = manifests.flatMap(m => m.annotations);
      expect(annotations.length).toBe(set.labels ?? 0);
      expect(annotations.filter(a => !names.has(a.sample_name))).toEqual([]);
    }
  );

  it('has unique ids', () => {
    const ids = DEMO_SAMPLES.map(set => set.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
