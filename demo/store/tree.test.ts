import {describe, expect, it} from 'vitest';

import {
  addFiles,
  clearAll,
  createStore,
  EMPTY_STATE,
  folderExists,
  listFolder,
  normalizePath,
  setLocation,
  setPreference,
  type DemoState,
} from '~/store/tree';

function file(name: string, text = name): File {
  return new File([text], name.slice(name.lastIndexOf('/') + 1), {type: 'text/plain'});
}

function withFiles(...paths: string[]): DemoState {
  return addFiles(
    EMPTY_STATE,
    paths.map(path => ({path, file: file(path)}))
  ).state;
}

describe('normalizePath', () => {
  it('drops empty, dot and parent segments', () => {
    expect(normalizePath('/a//b/./c/')).toBe('a/b/c');
    expect(normalizePath('../../etc/passwd')).toBe('etc/passwd');
    expect(normalizePath('a\\b.txt')).toBe('a/b.txt');
    expect(normalizePath('')).toBe('');
  });
});

describe('addFiles', () => {
  it('adds files at their paths with a source each', () => {
    const {state, added, replaced} = addFiles(EMPTY_STATE, [
      {path: 'photos/a.png', file: file('a.png', 'abc')},
      {path: 'b.txt', file: file('b.txt')},
    ]);
    expect([added, replaced]).toEqual([2, 0]);
    const a = state.files['photos/a.png'];
    expect(a).toMatchObject({name: 'a.png', size: 3});
    expect(a.source).toMatchObject({name: 'a.png', path: 'photos', size: 3});
    expect(a.source.id).not.toBe(state.files['b.txt'].source.id);
  });

  it('replaces a file at the same path with a new source', () => {
    const first = withFiles('a.txt');
    const before = first.files['a.txt'].source;
    const {state, added, replaced} = addFiles(first, [
      {path: '/a.txt', file: file('a.txt', 'longer text')},
    ]);
    expect([added, replaced]).toEqual([0, 1]);
    expect(Object.keys(state.files)).toEqual(['a.txt']);
    expect(state.files['a.txt'].size).toBe(11);
    expect(state.files['a.txt'].source.id).not.toBe(before.id);
  });

  it('keeps the same state when nothing usable was given', () => {
    const {state, added} = addFiles(EMPTY_STATE, [{path: '/', file: file('x')}]);
    expect(added).toBe(0);
    expect(state).toBe(EMPTY_STATE);
  });
});

describe('listFolder', () => {
  const state = withFiles(
    'b.txt',
    'A.txt',
    'docs/x.md',
    'img/2/p.png',
    'img/1.png',
    'file10.txt',
    'file9.txt'
  );

  it('lists folders first, then files, each by name', () => {
    const root = listFolder(state, '');
    expect(root.folders).toEqual(['docs', 'img']);
    expect(root.files.map(f => f.name)).toEqual([
      'A.txt',
      'b.txt',
      'file9.txt',
      'file10.txt',
    ]);
  });

  it('lists one level of a nested folder', () => {
    const img = listFolder(state, 'img');
    expect(img.folders).toEqual(['2']);
    expect(img.files.map(f => f.path)).toEqual(['img/1.png']);
  });

  it('knows which folders exist', () => {
    expect(folderExists(state, '')).toBe(true);
    expect(folderExists(state, 'img/2')).toBe(true);
    expect(folderExists(state, 'im')).toBe(false);
  });
});

describe('clearAll', () => {
  it('removes files, returns to the root and keeps the viewer rules', () => {
    let state = withFiles('a/b.txt');
    state = setLocation(state, {folder: 'a', archive: null});
    state = setPreference(state, 'ext', 'txt', 'hex');
    const cleared = clearAll(state);
    expect(cleared.files).toEqual({});
    expect(cleared.location).toEqual({folder: '', archive: null});
    expect(cleared.preferences).toEqual([
      {matchKind: 'ext', pattern: 'txt', viewerId: 'hex'},
    ]);
  });
});

describe('setPreference', () => {
  it('replaces the rule for the same pattern', () => {
    let state = setPreference(EMPTY_STATE, 'ext', 'txt', 'hex');
    state = setPreference(state, 'mime', 'text/plain', 'text');
    state = setPreference(state, 'ext', 'txt', 'text');
    expect(state.preferences).toEqual([
      {matchKind: 'mime', pattern: 'text/plain', viewerId: 'text'},
      {matchKind: 'ext', pattern: 'txt', viewerId: 'text'},
    ]);
  });
});

describe('createStore', () => {
  it('notifies only when the state changes', () => {
    const store = createStore(EMPTY_STATE);
    let calls = 0;
    const off = store.subscribe(() => calls++);
    store.setState(s => s);
    store.setState(s => setLocation(s, {folder: 'a', archive: null}));
    off();
    store.setState(s => setLocation(s, {folder: 'b', archive: null}));
    expect(calls).toBe(1);
  });
});
