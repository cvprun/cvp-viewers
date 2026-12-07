import {describe, expect, it} from 'vitest';

import {createBlobSource, openArchive} from '@cvprun/viewers/core';

import {
  archiveProblem,
  entrySource,
  innerChild,
  innerParent,
  listArchiveFolder,
} from '~/screens/ArchiveFolder';
import {makeZip} from '~/test/zip';

function zipSource(name: string, bytes: Uint8Array<ArrayBuffer>) {
  return createBlobSource(new Blob([bytes]), {id: `test:${name}`, name});
}

const decoder = new TextDecoder();

describe('listArchiveFolder', () => {
  it('lists the root of a zip like a folder', async () => {
    const parent = zipSource(
      'root.zip',
      makeZip({'b.txt': 'bee', 'a.txt': 'ay', 'docs/x.md': '# x', 'img/2/p.txt': 'p'})
    );
    const index = await openArchive(parent);
    const root = listArchiveFolder(parent, index, '');
    expect(root.folders).toEqual(['docs', 'img']);
    expect(root.files.map(item => item.entry.name)).toEqual(['a.txt', 'b.txt']);
    expect(root.files[0].source).toMatchObject({name: 'a.txt', path: 'root.zip!/'});
    expect(decoder.decode(await root.files[1].source.readAll())).toBe('bee');
  });

  it('walks into nested folders and back out', async () => {
    const parent = zipSource(
      'nested.zip',
      makeZip({'img/2/p.txt': 'p', 'img/1.txt': '1'})
    );
    const index = await openArchive(parent);
    const img = innerChild('', 'img');
    expect(img).toBe('img/');
    const listing = listArchiveFolder(parent, index, img);
    expect(listing.folders).toEqual(['2']);
    expect(listing.files.map(item => item.source.path)).toEqual(['nested.zip!/img/']);
    const deep = listArchiveFolder(parent, index, innerChild(img, '2'));
    expect(deep.files.map(item => item.entry.path)).toEqual(['img/2/p.txt']);
    expect(innerParent('img/2/')).toBe('img/');
    expect(innerParent('img/')).toBe('');
    expect(innerParent('')).toBeNull();
  });

  it('gives the same source for the same entry', async () => {
    const parent = zipSource('same.zip', makeZip({'a.txt': 'a'}));
    const index = await openArchive(parent);
    const [entry] = index.entries;
    expect(entrySource(parent, index, entry)).toBe(entrySource(parent, index, entry));
  });
});

describe('archiveProblem', () => {
  it('reports an unreadable archive as a format problem', async () => {
    const broken = zipSource('broken.zip', new TextEncoder().encode('not a zip'));
    const error = await openArchive(broken).catch((e: unknown) => e);
    expect(archiveProblem(error)).toBe('format');
    expect(archiveProblem(new Error('x'))).toBe('other');
  });
});
