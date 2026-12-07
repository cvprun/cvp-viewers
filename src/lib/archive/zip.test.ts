import {beforeEach, describe, expect, it} from 'vitest';

import {buildZip, EUC_KR_NAME} from '@/lib/archive/__tests__/zip-fixture';
import {createArchiveEntrySource} from '@/lib/archive/entry-source';
import {listDir} from '@/lib/archive/list-dir';
import {ArchiveFormatError} from '@/lib/archive/types';
import {decodeEntryName, normalizeEntryPath, openZip} from '@/lib/archive/zip';
import type {FileSource} from '@/lib/file-source';

const text = (value: string) => new TextEncoder().encode(value);

interface ProbeSource extends FileSource {
  reads: {offset: number; length?: number}[];
}

/** 어떤 구간을 몇 번 읽었는지 기록하는 소스. */
function memorySource(bytes: Uint8Array, name = 'pack.zip'): ProbeSource {
  const reads: {offset: number; length?: number}[] = [];
  return {
    id: `mem/${name}`,
    name,
    path: '',
    size: bytes.byteLength,
    declaredMime: 'application/zip',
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

let archive: Uint8Array;

beforeEach(async () => {
  archive = await buildZip([
    {name: 'readme.txt', data: text('hello archive')},
    {name: 'images/'},
    {name: 'images/page_1.png', data: text('PNGDATA-1')},
    {name: 'images/page_2.png', data: text('PNGDATA-2'), method: 8},
  ]);
});

describe('openZip', () => {
  it('lists every entry with its size and kind', async () => {
    const index = await openZip(memorySource(archive));
    expect(index.format).toBe('zip');
    expect(index.entries.map(e => e.path)).toEqual([
      'readme.txt',
      'images',
      'images/page_1.png',
      'images/page_2.png',
    ]);
    expect(index.entries[1].dir).toBe(true);
    expect(index.entries[0].size).toBe(13);
    expect(index.entries[2].storage).toBe('stored');
    expect(index.entries[3].storage).toBe('deflate');
  });

  it('reads only the tail and the central directory, not the payload', async () => {
    // 목차만 읽는다는 것을 보이려면 본문이 충분히 커야 한다.
    const heavy = await buildZip([
      {name: 'big.bin', data: new Uint8Array(400_000)},
      {name: 'small.txt', data: text('x')},
    ]);
    const source = memorySource(heavy);
    await openZip(source);

    // 꼬리 1회 + 중앙 디렉토리 1회.
    expect(source.reads).toHaveLength(2);
    const totalRead = source.reads.reduce((sum, r) => sum + (r.length ?? 0), 0);
    expect(totalRead).toBeLessThan(heavy.byteLength / 4);
  });

  it('survives an end-of-central-directory comment', async () => {
    const withComment = await buildZip([{name: 'a.txt', data: text('x')}], {
      comment: 'built by cvp tests',
    });
    const index = await openZip(memorySource(withComment));
    expect(index.entries.map(e => e.path)).toEqual(['a.txt']);
  });

  it('reads zip64 sizes and offsets out of the extra field', async () => {
    const big = await buildZip([
      {name: 'huge.bin', data: text('0123456789'), zip64: true},
    ]);
    const index = await openZip(memorySource(big));
    expect(index.entries[0].size).toBe(10);
    expect(index.entries[0].localHeaderOffset).toBe(0);
  });

  it('marks encrypted and unknown compression methods as unsupported', async () => {
    const odd = await buildZip([
      {name: 'locked.txt', data: text('secret'), encrypted: true},
      {name: 'lzma.bin', data: text('xxxx'), method: 14},
    ]);
    const index = await openZip(memorySource(odd));
    expect(index.entries[0].storage).toBe('unsupported');
    expect(index.entries[0].encrypted).toBe(true);
    expect(index.entries[1].storage).toBe('unsupported');
  });

  it('drops entries that point outside the archive', async () => {
    const nasty = await buildZip([
      {name: '../escape.txt', data: text('no')},
      {name: 'safe.txt', data: text('yes')},
    ]);
    const index = await openZip(memorySource(nasty));
    expect(index.entries.map(e => e.path)).toEqual(['safe.txt']);
    expect(index.warnings.some(w => w.startsWith('unsafe-path'))).toBe(true);
  });

  it('rejects a file that has no central directory', async () => {
    await expect(
      openZip(memorySource(text('not a zip at all')))
    ).rejects.toBeInstanceOf(ArchiveFormatError);
  });
});

describe('file name decoding', () => {
  it('reads euc-kr names when the utf-8 flag is absent', async () => {
    const korean = await buildZip([
      {
        name: EUC_KR_NAME.text,
        rawName: EUC_KR_NAME.bytes,
        utf8: false,
        data: text('a'),
      },
    ]);
    const index = await openZip(memorySource(korean));
    expect(index.entries[0].name).toBe(EUC_KR_NAME.text);
    expect(index.encoding).toBe('euc-kr');
  });

  it('trusts the utf-8 flag when it is set', () => {
    const raw = new TextEncoder().encode('사진.png');
    expect(decodeEntryName(raw, true).name).toBe('사진.png');
  });

  it('can be forced to a specific encoding', async () => {
    const korean = await buildZip([
      {
        name: EUC_KR_NAME.text,
        rawName: EUC_KR_NAME.bytes,
        utf8: false,
        data: text('a'),
      },
    ]);
    const index = await openZip(memorySource(korean), {encoding: 'windows-1252'});
    expect(index.entries[0].name).not.toBe(EUC_KR_NAME.text);
  });
});

describe('normalizeEntryPath', () => {
  it('turns backslashes into slashes and drops leading ones', () => {
    expect(normalizeEntryPath('\\a\\b.txt')).toBe('a/b.txt');
    expect(normalizeEntryPath('/a/b.txt')).toBe('a/b.txt');
  });

  it('refuses paths that walk up', () => {
    expect(normalizeEntryPath('../a.txt')).toBeNull();
    expect(normalizeEntryPath('a/../../b.txt')).toBeNull();
  });

  it('refuses an empty path', () => {
    expect(normalizeEntryPath('/')).toBeNull();
  });
});

describe('listDir', () => {
  it('shows one folder level at a time', async () => {
    const index = await openZip(memorySource(archive));
    const root = listDir(index, '');
    expect(root.folders).toEqual(['images']);
    expect(root.files.map(f => f.name)).toEqual(['readme.txt']);

    const inner = listDir(index, 'images/');
    expect(inner.files.map(f => f.name)).toEqual(['page_1.png', 'page_2.png']);
  });

  it('invents folders the archive never declared', async () => {
    const implicit = await buildZip([{name: 'a/b/c.txt', data: text('deep')}]);
    const index = await openZip(memorySource(implicit));
    expect(listDir(index, '').folders).toEqual(['a']);
    expect(listDir(index, 'a/').folders).toEqual(['b']);
    expect(listDir(index, 'a/b/').files.map(f => f.name)).toEqual(['c.txt']);
  });
});

describe('createArchiveEntrySource', () => {
  it('reads a stored entry straight out of the parent, byte range and all', async () => {
    const parent = memorySource(archive);
    const index = await openZip(parent);
    const entry = index.entries.find(e => e.path === 'images/page_1.png')!;
    const source = createArchiveEntrySource({parent, index, entry});

    const before = parent.reads.length;
    const bytes = await source.read({offset: 3, length: 4});
    expect(new TextDecoder().decode(bytes)).toBe('DATA');

    // 로컬 헤더 1회 + 데이터 1회. 아카이브를 통째로 받지 않는다.
    expect(parent.reads.length - before).toBe(2);
  });

  it('offers no way to write, so the shell cannot open it for editing', async () => {
    const parent = memorySource(archive);
    const index = await openZip(parent);
    const entry = index.entries.find(e => e.path === 'images/page_1.png')!;
    const source = createArchiveEntrySource({parent, index, entry});

    // 아카이브를 다시 패킹하는 일은 이 기능의 범위 밖이다. 능력이 없다는 사실이
    // 그대로 "편집 불가" 로 화면에 나타난다.
    expect(source.write).toBeUndefined();
    expect(source.saveAs).toBeUndefined();
  });

  it('inflates a deflate entry once and reuses it', async () => {
    const parent = memorySource(archive);
    const index = await openZip(parent);
    const entry = index.entries.find(e => e.path === 'images/page_2.png')!;
    const source = createArchiveEntrySource({parent, index, entry});

    const first = await source.readAll();
    expect(new TextDecoder().decode(first)).toBe('PNGDATA-2');

    const before = parent.reads.length;
    const slice = await source.read({offset: 0, length: 3});
    expect(new TextDecoder().decode(slice)).toBe('PNG');
    expect(parent.reads.length).toBe(before);
  });

  it('refuses to open an entry it cannot decompress', async () => {
    const odd = await buildZip([
      {name: 'locked.txt', data: text('x'), encrypted: true},
    ]);
    const parent = memorySource(odd);
    const index = await openZip(parent);
    const source = createArchiveEntrySource({parent, index, entry: index.entries[0]});

    await expect(source.readAll()).rejects.toThrow(/Unsupported/);
  });

  it('gives each entry a stable id derived from the parent', async () => {
    const parent = memorySource(archive);
    const index = await openZip(parent);
    const source = createArchiveEntrySource({parent, index, entry: index.entries[0]});
    expect(source.id).toBe('mem/pack.zip!/readme.txt');
  });
});

describe('nested archives', () => {
  it('reads an inner stored archive through the parent, byte range and all', async () => {
    const inner = await buildZip([{name: 'page.png', data: text('INNERIMG')}]);
    const outer = await buildZip([{name: 'book.cbz', data: inner}]);

    const parent = memorySource(outer, 'outer.zip');
    const outerIndex = await openZip(parent);
    const innerSource = createArchiveEntrySource({
      parent,
      index: outerIndex,
      entry: outerIndex.entries[0],
    });

    // 안쪽 아카이브를 다시 연다 — 무압축이라 부모의 부분 읽기로 위임된다.
    const innerIndex = await openZip(innerSource);
    expect(innerIndex.entries.map(e => e.path)).toEqual(['page.png']);

    const leaf = createArchiveEntrySource({
      parent: innerSource,
      index: innerIndex,
      entry: innerIndex.entries[0],
    });
    const bytes = await leaf.readAll();
    expect(new TextDecoder().decode(bytes)).toBe('INNERIMG');
  });

  it('never pulls the whole outer archive to read one inner entry', async () => {
    const inner = await buildZip([{name: 'page.png', data: text('X'.repeat(64))}]);
    const padding = new Uint8Array(400_000);
    const outer = await buildZip([
      {name: 'filler.bin', data: padding},
      {name: 'book.cbz', data: inner},
    ]);

    const parent = memorySource(outer, 'outer.zip');
    const outerIndex = await openZip(parent);
    const entry = outerIndex.entries.find(e => e.path === 'book.cbz')!;
    const innerSource = createArchiveEntrySource({parent, index: outerIndex, entry});

    const before = parent.reads.reduce((sum, r) => sum + (r.length ?? 0), 0);
    const innerIndex = await openZip(innerSource);
    const leaf = createArchiveEntrySource({
      parent: innerSource,
      index: innerIndex,
      entry: innerIndex.entries[0],
    });
    await leaf.readAll();

    const after = parent.reads.reduce((sum, r) => sum + (r.length ?? 0), 0);
    expect(after - before).toBeLessThan(padding.byteLength / 4);
  });

  it('inflates a deflated inner archive once, then serves it from memory', async () => {
    const inner = await buildZip([{name: 'note.txt', data: text('deep')}]);
    const outer = await buildZip([{name: 'inner.zip', data: inner, method: 8}]);

    const parent = memorySource(outer, 'outer.zip');
    const outerIndex = await openZip(parent);
    const innerSource = createArchiveEntrySource({
      parent,
      index: outerIndex,
      entry: outerIndex.entries[0],
    });

    const innerIndex = await openZip(innerSource);
    const before = parent.reads.length;
    const leaf = createArchiveEntrySource({
      parent: innerSource,
      index: innerIndex,
      entry: innerIndex.entries[0],
    });
    expect(new TextDecoder().decode(await leaf.readAll())).toBe('deep');
    // 압축을 이미 풀어 뒀으므로 바깥 아카이브를 다시 읽지 않는다.
    expect(parent.reads.length).toBe(before);
  });
});
