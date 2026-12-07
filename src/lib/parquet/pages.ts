/**
 * Reads a Parquet file one page of rows at a time for a virtualized table.
 * A page is `pageSize` rows read with `parquetRead({rowStart, rowEnd})`, so
 * only the row groups (and column chunks) holding those rows are fetched.
 * Recent pages stay in an LRU; a page asked for twice while loading is read
 * once (roadmap D10).
 */
import {
  type AsyncBuffer,
  type FileMetaData,
  type ParquetParsers,
  parquetRead,
  type ParquetReadOptions,
} from 'hyparquet';

export const PARQUET_PAGE_SIZE = 1000;
export const PARQUET_MAX_PAGES = 20;

export type ParquetRowObject = Record<string, unknown>;

/**
 * Timestamps and dates become UTC milliseconds (numbers) instead of `Date`,
 * so cells format them with the user's time settings. Nulls stay null.
 */
export const PARQUET_PARSERS: Partial<ParquetParsers> = {
  timestampFromMilliseconds: (v: bigint) => (v == null ? null : Number(v)),
  timestampFromMicroseconds: (v: bigint) => (v == null ? null : Number(v / 1000n)),
  timestampFromNanoseconds: (v: bigint) => (v == null ? null : Number(v / 1_000_000n)),
  dateFromDays: (v: number) => (v == null ? null : v * 86_400_000),
};

export interface ParquetPageLoaderOptions {
  file: AsyncBuffer;
  metadata: FileMetaData;
  pageSize?: number;
  maxPages?: number;
  /** Injected in tests. */
  read?: (options: ParquetReadOptions) => Promise<void>;
}

export class ParquetPageLoader {
  readonly pageSize: number;
  readonly rows: number;
  private readonly maxPages: number;
  private readonly file: AsyncBuffer;
  private readonly metadata: FileMetaData;
  private readonly read: (options: ParquetReadOptions) => Promise<void>;
  private readonly pages = new Map<number, ParquetRowObject[]>();
  private readonly pending = new Map<number, Promise<ParquetRowObject[]>>();
  private aborted = false;

  constructor({
    file,
    metadata,
    pageSize = PARQUET_PAGE_SIZE,
    maxPages = PARQUET_MAX_PAGES,
    read = parquetRead,
  }: ParquetPageLoaderOptions) {
    this.file = file;
    this.metadata = metadata;
    this.pageSize = pageSize;
    this.maxPages = maxPages;
    this.read = read;
    this.rows = Number(metadata.num_rows);
  }

  get pageCount(): number {
    return Math.ceil(this.rows / this.pageSize);
  }

  pageOf(row: number): number {
    return Math.floor(row / this.pageSize);
  }

  /** A loaded page, without loading it (and without touching the LRU order). */
  peek(index: number): ParquetRowObject[] | undefined {
    return this.pages.get(index);
  }

  /** The row at `row` if its page is loaded. */
  row(row: number): ParquetRowObject | undefined {
    return this.pages.get(this.pageOf(row))?.[row % this.pageSize];
  }

  page(index: number): Promise<ParquetRowObject[]> {
    if (this.aborted) return Promise.reject(abortError());
    if (index < 0 || index >= this.pageCount) return Promise.resolve([]);
    const loaded = this.pages.get(index);
    if (loaded) {
      this.pages.delete(index);
      this.pages.set(index, loaded);
      return Promise.resolve(loaded);
    }
    const inflight = this.pending.get(index);
    if (inflight) return inflight;

    const rowStart = index * this.pageSize;
    const rowEnd = Math.min(this.rows, rowStart + this.pageSize);
    const promise = new Promise<ParquetRowObject[]>((resolve, reject) => {
      this.read({
        file: this.file,
        metadata: this.metadata,
        rowStart,
        rowEnd,
        rowFormat: 'object',
        // Byte arrays without a string annotation are shown as a size, not text.
        utf8: false,
        parsers: PARQUET_PARSERS,
        onComplete: rows => resolve(rows as ParquetRowObject[]),
      }).catch(reject);
    })
      .then(rows => {
        if (this.aborted) throw abortError();
        this.pages.set(index, rows);
        while (this.pages.size > this.maxPages) {
          const oldest = this.pages.keys().next().value as number;
          this.pages.delete(oldest);
        }
        return rows;
      })
      .finally(() => {
        this.pending.delete(index);
      });
    this.pending.set(index, promise);
    return promise;
  }

  /** Drops everything; later and pending `page()` calls reject with AbortError. */
  abort(): void {
    this.aborted = true;
    this.pages.clear();
  }
}

function abortError(): Error {
  return new DOMException('The page load was aborted', 'AbortError');
}
