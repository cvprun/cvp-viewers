import {describe, expect, it} from 'vitest';

import {buildTar, paxRecord} from '@/lib/archive/__tests__/tar-fixture';
import {createArchiveEntrySource} from '@/lib/archive/entry-source';
import {listDir} from '@/lib/archive/list-dir';
import {openTar, parsePax, readNumeric} from '@/lib/archive/tar';
import {ArchiveFormatError} from '@/lib/archive/types';
import type {FileSource} from '@/lib/file-source';

const text = (value: string) => new TextEncoder().encode(value);

interface ProbeSource extends FileSource {
  reads: {offset: number; length?: number}[];
}

function memorySource(bytes: Uint8Array, name = 'pack.tar'): ProbeSource {
  const reads: {offset: number; length?: number}[] = [];
  return {
    id: `mem/${name}`,
    name,
    path: '',
    size: bytes.byteLength,
    declaredMime: 'application/x-tar',
    reads,
    async read(range) {
      reads.push({...range});
      const end = range.length == null ? bytes.byteLength : range.offset + range.length;
      return bytes.subarray(range.offset, Math.min(end, bytes.byteLength));
    },
    async readAll() {
      return bytes.slice().buffer as ArrayBuffer;
    },
    async url() {
      return {url: 'blob:mem', mode: 'blob' as const};
    },
    async previewUrl() {
      return null;
    },
    async prefetch() {},
    dispose() {},
  };
}

describe('readNumeric', () => {
  it('reads the usual octal ascii field', () => {
    const block = new Uint8Array(12);
    block.set(text('00000000144\0'));
    expect(readNumeric(block, 0, 12)).toBe(0o144);
  });

  it('reads a base-256 field, which is how sizes past 8GiB are written', () => {
    const block = new Uint8Array(12);
    block[0] = 0x80;
    block[10] = 0x01;
    block[11] = 0x00;
    expect(readNumeric(block, 0, 12)).toBe(256);
  });

  it('treats an empty field as zero', () => {
    expect(readNumeric(new Uint8Array(12), 0, 12)).toBe(0);
  });
});

describe('parsePax', () => {
  it('reads length-prefixed records', () => {
    const bytes = new Uint8Array([
      ...paxRecord('path', 'very/long/name.txt'),
      ...paxRecord('size', '12345'),
    ]);
    expect(parsePax(bytes)).toEqual({path: 'very/long/name.txt', size: '12345'});
  });

  it('stops cleanly on malformed input', () => {
    expect(parsePax(text('garbage'))).toEqual({});
  });
});

describe('openTar', () => {
  it('lists files and directories with their sizes', async () => {
    const tar = buildTar([
      {name: 'readme.txt', data: text('hello tar')},
      {name: 'images/', typeflag: '5'},
      {name: 'images/a.png', data: text('IMG')},
    ]);
    const index = await openTar(memorySource(tar));

    expect(index.format).toBe('tar');
    expect(index.entries.map(e => e.path)).toEqual([
      'readme.txt',
      'images',
      'images/a.png',
    ]);
    expect(index.entries[1].dir).toBe(true);
    expect(index.entries[0].size).toBe(9);
  });

  it('joins the ustar prefix back onto the name', async () => {
    const tar = buildTar([{name: 'deep.txt', prefix: 'a/b/c', data: text('x')}]);
    const index = await openTar(memorySource(tar));
    expect(index.entries[0].path).toBe('a/b/c/deep.txt');
  });

  it('applies a GNU long name to the entry that follows', async () => {
    const longName = `${'d'.repeat(120)}/file.txt`;
    const tar = buildTar([
      {name: '././@LongLink', typeflag: 'L', data: text(longName)},
      {name: 'truncated', data: text('body')},
    ]);
    const index = await openTar(memorySource(tar));
    expect(index.entries).toHaveLength(1);
    expect(index.entries[0].path).toBe(longName);
  });

  it('applies a pax path and size to the entry that follows', async () => {
    const tar = buildTar([
      {
        name: 'PaxHeaders/0',
        typeflag: 'x',
        data: new Uint8Array([...paxRecord('path', 'renamed/by-pax.txt')]),
      },
      {name: 'placeholder', data: text('body')},
    ]);
    const index = await openTar(memorySource(tar));
    expect(index.entries[0].path).toBe('renamed/by-pax.txt');
  });

  it('reads a base-256 size', async () => {
    const tar = buildTar([{name: 'big.bin', data: text('0123456789'), base256: true}]);
    const index = await openTar(memorySource(tar));
    expect(index.entries[0].size).toBe(10);
  });

  it('shows entries it cannot open, rather than hiding them', async () => {
    const tar = buildTar([
      {name: 'link', typeflag: '2'},
      {name: 'real.txt', data: text('x')},
    ]);
    const index = await openTar(memorySource(tar));
    expect(index.entries[0].storage).toBe('unsupported');
    expect(index.entries[1].storage).toBe('stored');
  });

  it('drops entries that walk out of the archive', async () => {
    const tar = buildTar([
      {name: '../escape.txt', data: text('no')},
      {name: 'safe.txt', data: text('yes')},
    ]);
    const index = await openTar(memorySource(tar));
    expect(index.entries.map(e => e.path)).toEqual(['safe.txt']);
    expect(index.warnings.some(w => w.startsWith('unsafe-path'))).toBe(true);
  });

  it('stops at the trailing zero blocks instead of running off the end', async () => {
    const tar = buildTar([{name: 'a.txt', data: text('x')}]);
    const withJunk = new Uint8Array(tar.byteLength + 512);
    withJunk.set(tar);
    const index = await openTar(memorySource(withJunk));
    expect(index.entries.map(e => e.path)).toEqual(['a.txt']);
  });

  it('refuses a file that is not a tar at all', async () => {
    await expect(openTar(memorySource(text('just some text')))).rejects.toBeInstanceOf(
      ArchiveFormatError
    );
  });

  it('skips over payloads instead of reading them', async () => {
    // 헤더만 훑는다는 것을 보이려면 본문이 훑기 청크(1MiB)보다 훨씬 커야 한다.
    const tar = buildTar([
      {name: 'big-a.bin', data: new Uint8Array(8 * 1024 * 1024)},
      {name: 'big-b.bin', data: new Uint8Array(8 * 1024 * 1024)},
      {name: 'small.txt', data: text('x')},
    ]);
    const source = memorySource(tar);
    const index = await openTar(source);

    expect(index.entries).toHaveLength(3);
    const totalRead = source.reads.reduce((sum, r) => sum + (r.length ?? 0), 0);
    expect(totalRead).toBeLessThan(tar.byteLength / 4);
  });

  it('feeds listDir the same way zip does', async () => {
    const tar = buildTar([
      {name: 'a/b/c.txt', data: text('deep')},
      {name: 'root.txt', data: text('top')},
    ]);
    const index = await openTar(memorySource(tar));
    expect(listDir(index, '').folders).toEqual(['a']);
    expect(listDir(index, '').files.map(f => f.name)).toEqual(['root.txt']);
  });
});

describe('tar entry sources', () => {
  it('reads a byte range straight out of the parent', async () => {
    const tar = buildTar([{name: 'data.bin', data: text('ABCDEFGH')}]);
    const parent = memorySource(tar);
    const index = await openTar(parent);
    const source = createArchiveEntrySource({parent, index, entry: index.entries[0]});

    const before = parent.reads.length;
    const bytes = await source.read({offset: 2, length: 3});
    expect(new TextDecoder().decode(bytes)).toBe('CDE');
    // tar 은 로컬 헤더를 다시 읽을 필요가 없다 — 데이터 1회뿐이다.
    expect(parent.reads.length - before).toBe(1);
  });
});
