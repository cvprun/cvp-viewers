/**
 * A `FileSource` as a hyparquet `AsyncBuffer`: hyparquet asks for byte ranges
 * (the footer, then the column chunks of the row groups it reads) and each
 * becomes one `source.read`. Nothing else of the file is fetched.
 * Design: docs/plans/time-series-table-view-roadmap.md §4.4.
 */
import type {FileSource} from '@/lib/file-source/types';

import type {AsyncBuffer} from 'hyparquet';

/** Bytes of recent slices kept for reuse (pages of one row group share them). */
export const PARQUET_SLICE_CACHE_BYTES = 64 * 1024 * 1024;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength &&
    bytes.buffer instanceof ArrayBuffer
  ) {
    return bytes.buffer;
  }
  return bytes.slice().buffer as ArrayBuffer;
}

/**
 * Byte-range reader over a source. Slices already asked for (or in flight)
 * are shared, and the cache is bounded by size — hyparquet's own
 * `cachedAsyncBuffer` keeps every slice forever, which would hold a whole
 * large file after a long scroll.
 */
export function fileSourceBuffer(
  source: Pick<FileSource, 'size' | 'read'>,
  {
    signal,
    cacheBytes = PARQUET_SLICE_CACHE_BYTES,
  }: {signal?: AbortSignal; cacheBytes?: number} = {}
): AsyncBuffer {
  const cache = new Map<string, {promise: Promise<ArrayBuffer>; bytes: number}>();
  let cached = 0;

  const evict = () => {
    for (const [key, entry] of cache) {
      if (cached <= cacheBytes || cache.size <= 1) break;
      cache.delete(key);
      cached -= entry.bytes;
    }
  };

  return {
    byteLength: source.size,
    slice(start: number, end?: number): Promise<ArrayBuffer> {
      const stop = Math.min(end ?? source.size, source.size);
      const key = `${start}:${stop}`;
      const hit = cache.get(key);
      if (hit) {
        // Most recently used goes last.
        cache.delete(key);
        cache.set(key, hit);
        return hit.promise;
      }
      const bytes = Math.max(0, stop - start);
      const promise = source
        .read({offset: start, length: bytes}, signal)
        .then(toArrayBuffer);
      cache.set(key, {promise, bytes});
      cached += bytes;
      // A failed read must not stay cached (a retry would get the same error).
      promise.catch(() => {
        if (cache.get(key)?.promise === promise) {
          cache.delete(key);
          cached -= bytes;
        }
      });
      evict();
      return promise;
    },
  };
}
