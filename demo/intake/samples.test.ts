import {execFileSync} from 'node:child_process';
import {readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {DEMO_SAMPLES} from '~/intake/samples';

const ROOT = join(__dirname, '..', '..');
const SAMPLES_DIR = join(ROOT, 'public', 'samples');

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

  // Cloudflare Pages 는 저장소에서 빌드하므로 git 이 무시하는 파일은 배포에 없다(그 견본만 404 가 된다).
  it('keeps no git-ignored file under public/', () => {
    const ignored = execFileSync(
      'git',
      ['ls-files', '--others', '--ignored', '--exclude-standard', '--', 'public'],
      {cwd: ROOT, encoding: 'utf8'}
    );
    expect(ignored.split('\n').filter(Boolean)).toEqual([]);
  });

  it('has unique ids', () => {
    const ids = DEMO_SAMPLES.map(set => set.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
