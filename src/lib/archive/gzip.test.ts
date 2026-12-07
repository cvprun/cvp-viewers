import {describe, expect, it} from 'vitest';

import {openArchive, clearArchiveCache} from '@/lib/archive';
import {buildTar} from '@/lib/archive/__tests__/tar-fixture';
import {expandGzip, gunzip} from '@/lib/archive/gzip';
import {ArchiveTooLargeError} from '@/lib/archive/types';
import {createMemorySource} from '@/lib/file-source';

const text = (value: string) => new TextEncoder().encode(value);

async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('gzip');
  const writer = stream.writable.getWriter();
  void writer.write(bytes as Uint8Array<ArrayBuffer>);
  void writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

describe('gunzip', () => {
  it('round-trips through the browser decompression stream', async () => {
    const original = text('hello gzip world');
    const compressed = await gzipBytes(original);
    const restored = await gunzip(compressed.slice().buffer as ArrayBuffer);
    expect(new TextDecoder().decode(restored)).toBe('hello gzip world');
  });
});

describe('expandGzip', () => {
  it('hands back a tar-shaped source', async () => {
    const tar = buildTar([{name: 'a.txt', data: text('x')}]);
    const compressed = await gzipBytes(tar);
    const source = createMemorySource(compressed, {
      id: 'mem/pack.tar.gz',
      name: 'pack.tar.gz',
      declaredMime: 'application/gzip',
    });

    const expanded = await expandGzip(source);
    expect(expanded.name).toBe('pack.tar');
    expect(expanded.size).toBe(tar.byteLength);
  });

  it('hands back a source that cannot be written to', async () => {
    const tar = buildTar([{name: 'a.txt', data: text('x')}]);
    const source = createMemorySource(await gzipBytes(tar), {
      id: 'mem/pack.tar.gz',
      name: 'pack.tar.gz',
    });

    const expanded = await expandGzip(source);
    expect(expanded.write).toBeUndefined();
    expect(expanded.saveAs).toBeUndefined();
  });

  it('refuses to expand something larger than it can hold in memory', async () => {
    const source = createMemorySource(new Uint8Array(1024), {
      id: 'mem/huge.tgz',
      name: 'huge.tgz',
    });

    await expect(expandGzip(source, {limit: 512})).rejects.toBeInstanceOf(
      ArchiveTooLargeError
    );
  });

  it('reports progress while it reads', async () => {
    const compressed = await gzipBytes(buildTar([{name: 'a.txt', data: text('x')}]));
    const source = createMemorySource(compressed, {id: 'mem/p.tgz', name: 'p.tgz'});
    const seen: number[] = [];
    await expandGzip(source, {onProgress: p => seen.push(p.loaded)});
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe('openArchive format dispatch', () => {
  it('opens a tar.gz by unwrapping the gzip first', async () => {
    clearArchiveCache();
    const tar = buildTar([{name: 'inside.txt', data: text('compressed tar entry')}]);
    const compressed = await gzipBytes(tar);
    const source = createMemorySource(compressed, {
      id: 'mem/bundle.tar.gz',
      name: 'bundle.tar.gz',
      declaredMime: 'application/gzip',
    });

    const index = await openArchive(source);
    expect(index.format).toBe('tar');
    expect(index.entries.map(e => e.path)).toEqual(['inside.txt']);
  });

  it('opens a plain tar without unwrapping anything', async () => {
    clearArchiveCache();
    const tar = buildTar([{name: 'plain.txt', data: text('x')}]);
    const source = createMemorySource(tar, {id: 'mem/plain.tar', name: 'plain.tar'});

    const index = await openArchive(source);
    expect(index.format).toBe('tar');
  });

  it('reuses the parsed index for the same source', async () => {
    clearArchiveCache();
    const tar = buildTar([{name: 'a.txt', data: text('x')}]);
    const source = createMemorySource(tar, {id: 'mem/cached.tar', name: 'cached.tar'});

    const first = await openArchive(source);
    const second = await openArchive(source);
    expect(second).toBe(first);
  });
});
