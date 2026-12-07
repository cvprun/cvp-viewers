import {describe, expect, it} from 'vitest';

import {createArchiveEntrySource, openArchive} from '@/lib/archive';
import {createBlobSource} from '@/lib/file-source';
import {makeTexturedGlb, makeZip} from '@/test/sample-files';

describe('makeZip', () => {
  it('writes a zip the archive reader opens, folders included', async () => {
    const bytes = makeZip({'a.txt': 'alpha', 'docs/2024/b.md': '# b'});
    const parent = createBlobSource(new Blob([bytes]), {id: 'zip', name: 'x.zip'});
    const index = await openArchive(parent);
    expect(index.entries.map(e => e.path)).toEqual(['a.txt', 'docs/2024/b.md']);
    const entry = index.entries[1];
    const source = createArchiveEntrySource({parent, index, entry});
    expect(new TextDecoder().decode(await source.readAll())).toBe('# b');
  });

  it('gives the same bytes for the same input', () => {
    expect(makeZip({'a.txt': 'x'})).toEqual(makeZip({'a.txt': 'x'}));
  });
});

describe('makeTexturedGlb', () => {
  it('writes a GLB header, a JSON chunk and the image in the binary chunk', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const glb = makeTexturedGlb(png);
    const view = new DataView(glb.buffer);
    expect(view.getUint32(0, true)).toBe(0x46546c67);
    expect(view.getUint32(8, true)).toBe(glb.length);
    const jsonLength = view.getUint32(12, true);
    const json = JSON.parse(
      new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))
    ) as {
      bufferViews: {byteOffset: number; byteLength: number}[];
      images: {bufferView: number}[];
    };
    const image = json.bufferViews[json.images[0].bufferView];
    const binStart = 20 + jsonLength + 8;
    expect([
      ...glb.subarray(
        binStart + image.byteOffset,
        binStart + image.byteOffset + image.byteLength
      ),
    ]).toEqual([...png]);
  });
});
