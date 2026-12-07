import {readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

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
    '%s keeps its files in one folder that LICENSES.md describes',
    (_id, set) => {
      const folders = new Set(set.files.map(path => path.split('/')[0]));
      expect(folders.size).toBe(1);
      const licenses = readFileSync(join(SAMPLES_DIR, 'LICENSES.md'), 'utf8');
      expect(licenses).toContain(`(\`${[...folders][0]}/\`)`);
    }
  );

  it('has unique ids', () => {
    const ids = DEMO_SAMPLES.map(set => set.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
