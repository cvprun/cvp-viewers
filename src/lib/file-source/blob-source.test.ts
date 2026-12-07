import {describe, expect, it} from 'vitest';

import {createBlobSource, readBlobBytes, readBlobText} from '@/lib/file-source';

const decoder = new TextDecoder();

describe('createBlobSource', () => {
  const blob = new Blob(['hello world'], {type: 'text/plain'});
  const source = createBlobSource(blob, {id: 'b1', name: 'hello.txt'});

  it('describes the blob', () => {
    expect(source).toMatchObject({id: 'b1', name: 'hello.txt', size: 11, path: ''});
    expect(source.declaredMime).toBe('text/plain');
  });

  it('reads a byte range', async () => {
    expect(decoder.decode(await source.read({offset: 6, length: 5}))).toBe('world');
  });

  it('clamps a range past the end', async () => {
    expect(decoder.decode(await source.read({offset: 9, length: 100}))).toBe('ld');
    expect((await source.read({offset: 50, length: 4})).byteLength).toBe(0);
  });

  it('reads to the end when no length is given', async () => {
    expect(decoder.decode(await source.read({offset: 6}))).toBe('world');
  });

  it('reads the whole blob and reports it', async () => {
    const seen: number[] = [];
    const buffer = await source.readAll(p => seen.push(p.loaded));
    expect(decoder.decode(new Uint8Array(buffer))).toBe('hello world');
    expect(seen).toEqual([11]);
  });
});

describe('readBlobBytes / readBlobText', () => {
  it('reads a file as bytes and as text', async () => {
    const file = new File(['가나다'], 'k.txt');
    expect(await readBlobText(file)).toBe('가나다');
    expect((await readBlobBytes(file)).byteLength).toBe(9);
  });
});
