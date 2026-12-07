import {describe, expect, it} from 'vitest';

import {droppedFromFiles} from '~/chrome/files';
import {ingest, placeUnder} from '~/intake/ingest';
import {EMPTY_STATE, setLocation} from '~/store/tree';

const f = (name: string) => new File(['x'], name);

describe('placeUnder', () => {
  it('puts dropped paths under the current folder', () => {
    expect(
      placeUnder('docs', [
        {path: 'a.txt', file: f('a.txt')},
        {path: 'pics/b.png', file: f('b.png')},
      ]).map(d => d.path)
    ).toEqual(['docs/a.txt', 'docs/pics/b.png']);
  });

  it('falls back to the file name when the path is empty', () => {
    expect(placeUnder('', [{path: '', file: f('c.txt')}]).map(d => d.path)).toEqual([
      'c.txt',
    ]);
  });
});

describe('droppedFromFiles', () => {
  it('keeps the folder path of a picked folder', () => {
    const picked = f('a.txt');
    Object.defineProperty(picked, 'webkitRelativePath', {value: 'root/sub/a.txt'});
    expect(droppedFromFiles([picked, f('b.txt')]).map(d => d.path)).toEqual([
      'root/sub/a.txt',
      'b.txt',
    ]);
  });
});

describe('ingest', () => {
  it('adds into the folder being viewed, even inside an archive', () => {
    const state = setLocation(EMPTY_STATE, {
      folder: 'x',
      archive: {path: 'x/a.zip', inner: 'in/'},
    });
    const result = ingest(state, [{path: 'n.txt', file: f('n.txt')}]);
    expect(result.added).toBe(1);
    expect(Object.keys(result.state.files)).toEqual(['x/n.txt']);
  });

  it('keeps deep folder paths from a dropped folder', () => {
    const result = ingest(EMPTY_STATE, [
      {path: 'photos/2024/03/b.png', file: f('b.png')},
      {path: 'photos/a.png', file: f('a.png')},
    ]);
    expect(Object.keys(result.state.files).sort()).toEqual([
      'photos/2024/03/b.png',
      'photos/a.png',
    ]);
  });

  it('reports nothing for an empty drop', () => {
    const result = ingest(EMPTY_STATE, []);
    expect([result.added, result.replaced]).toEqual([0, 0]);
    expect(result.state).toBe(EMPTY_STATE);
  });
});
