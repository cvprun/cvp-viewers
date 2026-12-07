import {describe, expect, it} from 'vitest';

import {filesFromDataTransfer, hasFiles} from '~/chrome/files';

/** `webkitGetAsEntry` 가 돌려주는 항목의 대역. 폴더는 `readEntries` 를 두 번에 나눠 준다(브라우저처럼). */
type Tree = {[name: string]: Tree | string};

function entry(name: string, node: Tree | string, parent = ''): FileSystemEntry {
  const fullPath = `${parent}/${name}`;
  if (typeof node === 'string') {
    return {
      name,
      fullPath,
      isFile: true,
      isDirectory: false,
      file: (resolve: (f: File) => void) => resolve(new File([node], name)),
    } as unknown as FileSystemEntry;
  }
  const children = Object.entries(node).map(([n, child]) => entry(n, child, fullPath));
  return {
    name,
    fullPath,
    isFile: false,
    isDirectory: true,
    createReader: () => {
      const batches = [children.slice(0, 1), children.slice(1), []];
      return {
        readEntries: (resolve: (e: FileSystemEntry[]) => void) =>
          resolve(batches.shift() ?? []),
      };
    },
  } as unknown as FileSystemEntry;
}

function transfer(roots: Tree, files: File[] = []): DataTransfer {
  const entries = Object.entries(roots).map(([name, node]) => entry(name, node));
  return {
    types: ['Files'],
    files,
    items: entries.map(e => ({kind: 'file', webkitGetAsEntry: () => e})),
  } as unknown as DataTransfer;
}

describe('filesFromDataTransfer', () => {
  it('reads a dropped folder with its relative paths, however deep', async () => {
    const dropped = await filesFromDataTransfer(
      transfer({
        photos: {'a.png': 'a', '2024': {'03': {'b.png': 'b'}}, empty: {}},
        'top.txt': 't',
      })
    );
    expect(dropped.map(d => d.path).sort()).toEqual([
      'photos/2024/03/b.png',
      'photos/a.png',
      'top.txt',
    ]);
  });

  it('gives nothing for an empty folder', async () => {
    expect(await filesFromDataTransfer(transfer({empty: {}}))).toEqual([]);
  });

  it('uses the file list when no folder was dropped', async () => {
    const file = new File(['x'], 'x.txt');
    const dropped = await filesFromDataTransfer(transfer({'x.txt': 'x'}, [file]));
    expect(dropped).toEqual([{path: 'x.txt', file}]);
  });
});

describe('hasFiles', () => {
  it('looks for the Files type', () => {
    expect(hasFiles({types: ['Files']} as unknown as DataTransfer)).toBe(true);
    expect(hasFiles({types: ['text/plain']} as unknown as DataTransfer)).toBe(false);
    expect(hasFiles(null)).toBe(false);
  });
});
