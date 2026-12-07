import {
  parquetMetadata,
  parquetMetadataAsync,
  type ParquetReadOptions,
} from 'hyparquet';
import {parquetRead} from 'hyparquet';
import {describe, expect, it, vi} from 'vitest';

import {
  mixedParquet,
  numbersParquet,
  RealmTextEncoder,
  recordingSource,
} from '@/lib/parquet/__tests__/fixtures';
import {ParquetPageLoader} from '@/lib/parquet/pages';
import {fileSourceBuffer} from '@/lib/parquet/source-buffer';

vi.stubGlobal('TextEncoder', RealmTextEncoder);

function loader(rows: number, opts: {maxPages?: number} = {}) {
  const buf = numbersParquet(rows);
  const read = vi.fn((o: ParquetReadOptions) => parquetRead(o));
  const l = new ParquetPageLoader({
    file: buf,
    metadata: parquetMetadata(buf),
    read,
    ...opts,
  });
  return {loader: l, read};
}

describe('ParquetPageLoader', () => {
  it.each([
    [999, 1, 999],
    [1000, 1, 1000],
    [1001, 2, 1],
  ])('splits %i rows into %i pages (last page %i rows)', async (rows, pages, last) => {
    const {loader: l} = loader(rows);
    expect(l.pageCount).toBe(pages);
    const lastPage = await l.page(pages - 1);
    expect(lastPage).toHaveLength(last);
    expect(lastPage[lastPage.length - 1]).toEqual({
      id: BigInt(rows - 1),
      value: (rows - 1) / 2,
    });
    expect(await l.page(pages)).toEqual([]);
  });

  it('reads a page asked for twice at once only once', async () => {
    const {loader: l, read} = loader(2500);
    const [a, b] = await Promise.all([l.page(1), l.page(1)]);
    expect(a).toBe(b);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0][0]).toMatchObject({rowStart: 1000, rowEnd: 2000});
    expect(l.row(1500)).toEqual({id: 1500n, value: 750});
  });

  it('evicts the least recently used page', async () => {
    const {loader: l, read} = loader(5000, {maxPages: 2});
    await l.page(0);
    await l.page(1);
    await l.page(0); // 0 is now the most recent
    await l.page(2); // evicts 1
    expect(l.peek(1)).toBeUndefined();
    expect(l.peek(0)).toBeDefined();
    await l.page(1);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it('rejects after abort', async () => {
    const {loader: l} = loader(10);
    l.abort();
    await expect(l.page(0)).rejects.toMatchObject({name: 'AbortError'});
  });

  it('decodes timestamps to ms and leaves raw bytes as bytes', async () => {
    const buf = mixedParquet();
    const l = new ParquetPageLoader({file: buf, metadata: parquetMetadata(buf)});
    const [first, second] = await l.page(0);
    expect(first.at_ms).toBe(Date.UTC(2026, 8, 24, 3, 4, 5));
    expect(first.at_us).toBe(Date.UTC(2026, 8, 24, 3, 4, 5));
    expect(first.day).toBe(20_720 * 86_400_000);
    expect(first.big).toBe(2n ** 53n + 1n);
    expect(first.raw).toBeInstanceOf(Uint8Array);
    expect(first.s).toBe('a');
    expect(first.tags).toEqual(['x', 'y']);
    expect(second.at_ms).toBeNull();
  });
});

describe('fileSourceBuffer', () => {
  it('reads only the footer and the row groups of the asked page', async () => {
    // 20 row groups of 250 rows; page 2 (rows 2000–2999) spans 4 of them.
    const buf = numbersParquet(5000, 250);
    const source = recordingSource(buf);
    const file = fileSourceBuffer(source);
    const metadata = await parquetMetadataAsync(file);
    const footerReads = source.reads.length;
    const l = new ParquetPageLoader({file, metadata});
    await l.page(2);
    const pageReads = source.reads.slice(footerReads);
    const groups = metadata.row_groups;
    const wanted = groups.slice(8, 12).flatMap(g => g.columns.map(c => c.meta_data!));
    const firstByte = Math.min(
      ...wanted.map(m => Number(m.dictionary_page_offset ?? m.data_page_offset))
    );
    const lastByte = Math.max(
      ...wanted.map(
        m =>
          Number(m.dictionary_page_offset ?? m.data_page_offset) +
          Number(m.total_compressed_size)
      )
    );
    expect(pageReads.length).toBeGreaterThan(0);
    for (const r of pageReads) {
      expect(r.offset).toBeGreaterThanOrEqual(firstByte);
      expect(r.offset + r.length).toBeLessThanOrEqual(lastByte);
    }
    // The footer read of a file this small covers it all (hyparquet reads the
    // last 512 KiB at once); the page itself fetches 4 of 20 row groups.
    const fetched = pageReads.reduce((sum, r) => sum + r.length, 0);
    expect(fetched).toBeLessThan(source.size / 3);
  });

  it('shares a slice read twice', async () => {
    const source = recordingSource(numbersParquet(10));
    const file = fileSourceBuffer(source);
    await Promise.all([file.slice(0, 4), file.slice(0, 4)]);
    expect(source.reads).toHaveLength(1);
  });

  it('forgets a failed read', async () => {
    let fail = true;
    const read = vi.fn(async () => {
      if (fail) throw new Error('offline');
      return new Uint8Array(4);
    });
    const file = fileSourceBuffer({size: 100, read});
    await expect(file.slice(0, 4)).rejects.toThrow('offline');
    fail = false;
    await expect(file.slice(0, 4)).resolves.toBeInstanceOf(ArrayBuffer);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps the cache under its byte bound', async () => {
    const source = recordingSource(new ArrayBuffer(1000));
    const file = fileSourceBuffer(source, {cacheBytes: 100});
    await file.slice(0, 60);
    await file.slice(100, 160); // evicts 0–60
    await file.slice(0, 60);
    expect(source.reads).toHaveLength(3);
  });
});
