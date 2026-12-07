/**
 * 청크 정렬 · 요청 병합 · LRU 캐시를 갖춘 부분 읽기 리더.
 *
 * R2 는 전송량이 아니라 **요청 수**로 과금한다(Class B). 아카이브 인덱싱이나
 * hex 스크롤은 작은 Range 를 수백 번 쏘기 쉬우므로, 바이트를 실제로 가져오는
 * 지점을 여기 하나로 모아 (1) 256KiB 로 정렬하고 (2) 인접 미스를 한 요청으로
 * 합치고 (3) 진행 중인 같은 청크 요청을 공유하고 (4) 순방향 선독을 붙인다.
 */

export interface RangeResponse {
  /**
   * 받은 바이트. `partial` 이 false 면 **오브젝트 전체**여야 한다 — 서버가
   * Range 를 무시한 것이므로 전부 캐시에 넣고 이후 요청을 없앤다.
   */
  data: Uint8Array;
  /** 오브젝트 전체 크기. */
  totalSize: number;
  /** 206 부분 응답이었는지. */
  partial: boolean;
}

export type RangeFetcher = (
  range: {offset: number; length: number},
  signal?: AbortSignal
) => Promise<RangeResponse>;

export interface ChunkedReaderOptions {
  chunkSize?: number;
  maxCacheBytes?: number;
  concurrency?: number;
  /** 미스를 채울 때 뒤이어 미리 받아 둘 청크 수(순방향). */
  readAhead?: number;
}

export const DEFAULT_CHUNK_SIZE = 256 * 1024;
export const DEFAULT_MAX_CACHE_BYTES = 32 * 1024 * 1024;

interface ReaderStats {
  requests: number;
  fetchedBytes: number;
  hits: number;
  misses: number;
}

/**
 * 공유 프로미스를 소비자 신호로 끊지 않고, **기다림만** 끊는다.
 *
 * 진행 중인 요청은 여러 소비자가 나눠 쓴다. 한 소비자가 취소했다고 그 fetch 를
 * 중단하면 같은 청크를 기다리던 다른 소비자까지 `AbortError` 를 받는다(React
 * StrictMode 의 이펙트 재실행이 바로 이 모양이다 — 첫 실행이 정리되며 취소한
 * 요청을 두 번째 실행이 이어받아 실패했다). 요청은 그대로 두고 캐시를 채우게
 * 하되, 취소한 쪽만 즉시 빠져나온다. 이미 나간 요청을 끊어도 R2 요청 수 과금은
 * 돌아오지 않으므로 잃는 것도 없다.
 */
function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortReason(signal));
      return;
    }
    const onAbort = () => reject(abortReason(signal));
    signal.addEventListener('abort', onAbort, {once: true});
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', onAbort);
    });
  });
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
}

export class ChunkedReader {
  private readonly chunkSize: number;
  private readonly maxCacheBytes: number;
  private readonly concurrency: number;
  private readonly readAhead: number;

  /** 청크 인덱스 → 바이트. Map 순서를 LRU 로 쓴다(접근 시 재삽입). */
  private readonly cache = new Map<number, Uint8Array>();
  private cachedBytes = 0;
  /** 진행 중 요청. 같은 청크를 두 번 받지 않게 프로미스를 공유한다. */
  private readonly inflight = new Map<number, Promise<void>>();

  private active = 0;
  private readonly waiters: (() => void)[] = [];

  /** 서버가 Range 를 무시하고 전체를 준 뒤로는 네트워크를 다시 타지 않는다. */
  private complete = false;

  /**
   * 리더가 스스로 소유하는 취소 신호. 소비자 신호는 절대 여기 묶지 않는다 —
   * 진행 중인 요청은 공유물이므로 `clear()`(소스 폐기)로만 끊는다.
   */
  private lifetime = new AbortController();

  readonly stats: ReaderStats = {requests: 0, fetchedBytes: 0, hits: 0, misses: 0};

  constructor(
    private readonly fetcher: RangeFetcher,
    public readonly totalSize: number,
    options: ChunkedReaderOptions = {}
  ) {
    this.chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
    this.maxCacheBytes = options.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES;
    this.concurrency = Math.max(1, options.concurrency ?? 4);
    this.readAhead = Math.max(0, options.readAhead ?? 1);
  }

  /** 캐시를 비운다. 소스를 버릴 때 호출한다. */
  clear(): void {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.cache.clear();
    this.inflight.clear();
    this.cachedBytes = 0;
    this.complete = false;
  }

  private chunkCount(): number {
    return Math.ceil(this.totalSize / this.chunkSize);
  }

  private chunkBounds(index: number): {offset: number; length: number} {
    const offset = index * this.chunkSize;
    return {offset, length: Math.min(this.chunkSize, this.totalSize - offset)};
  }

  private touch(index: number): Uint8Array | undefined {
    const hit = this.cache.get(index);
    if (hit) {
      this.cache.delete(index);
      this.cache.set(index, hit);
    }
    return hit;
  }

  private store(index: number, bytes: Uint8Array): void {
    if (this.cache.has(index)) {
      this.cachedBytes -= this.cache.get(index)!.byteLength;
      this.cache.delete(index);
    }
    this.cache.set(index, bytes);
    this.cachedBytes += bytes.byteLength;
    // 방금 넣은 청크까지 밀어내면 읽기가 실패하므로 최소 하나는 남긴다.
    while (this.cachedBytes > this.maxCacheBytes && this.cache.size > 1) {
      const oldest = this.cache.keys().next();
      if (oldest.done) {
        break;
      }
      this.cachedBytes -= this.cache.get(oldest.value)!.byteLength;
      this.cache.delete(oldest.value);
    }
  }

  private async withSlot<T>(run: () => Promise<T>): Promise<T> {
    if (this.active >= this.concurrency) {
      await new Promise<void>(resolve => this.waiters.push(resolve));
    }
    this.active += 1;
    try {
      return await run();
    } finally {
      this.active -= 1;
      this.waiters.shift()?.();
    }
  }

  /**
   * 연속한 청크 구간 하나를 한 요청으로 받아 캐시에 넣는다.
   * 진행 중이던 청크가 섞여 있으면 그 프로미스를 함께 기다린다.
   */
  private fetchRun(from: number, to: number): Promise<void> {
    const start = this.chunkBounds(from).offset;
    const last = this.chunkBounds(to);
    const length = last.offset + last.length - start;

    const promise = this.withSlot(async () => {
      this.stats.requests += 1;
      const res = await this.fetcher({offset: start, length}, this.lifetime.signal);
      this.stats.fetchedBytes += res.data.byteLength;

      if (!res.partial) {
        // 서버가 전체를 줬다: 전부 캐시하고 이후 요청을 없앤다.
        const whole = res.data;
        const count = this.chunkCount();
        for (let i = 0; i < count; i += 1) {
          const {offset, length: len} = this.chunkBounds(i);
          if (offset < whole.byteLength) {
            this.store(
              i,
              whole.subarray(offset, Math.min(offset + len, whole.byteLength))
            );
          }
        }
        this.complete = true;
        return;
      }

      for (let i = from; i <= to; i += 1) {
        const {offset, length: len} = this.chunkBounds(i);
        const begin = offset - start;
        this.store(i, res.data.subarray(begin, begin + len));
      }
    }).finally(() => {
      for (let i = from; i <= to; i += 1) {
        if (this.inflight.get(i) === promise) {
          this.inflight.delete(i);
        }
      }
    });

    for (let i = from; i <= to; i += 1) {
      this.inflight.set(i, promise);
    }
    return promise;
  }

  /** 요청 구간을 덮는 청크들을 확보한다. */
  private async ensure(first: number, last: number): Promise<void> {
    if (this.complete) {
      return;
    }
    const pending: Promise<void>[] = [];
    let runStart = -1;

    const flush = (end: number) => {
      if (runStart >= 0) {
        pending.push(this.fetchRun(runStart, end));
        runStart = -1;
      }
    };

    const limit = Math.min(last + this.readAhead, this.chunkCount() - 1);
    for (let i = first; i <= limit; i += 1) {
      if (this.cache.has(i)) {
        this.stats.hits += 1;
        flush(i - 1);
        continue;
      }
      const running = this.inflight.get(i);
      if (running) {
        flush(i - 1);
        // 선독 청크는 남의 요청을 기다리면서까지 붙잡지 않는다.
        if (i <= last) {
          pending.push(running);
        }
        continue;
      }
      this.stats.misses += 1;
      if (runStart < 0) {
        runStart = i;
      }
    }
    flush(limit);

    await Promise.all(pending);
  }

  /**
   * 구간을 읽는다. 소스 범위를 벗어나면 잘라서 돌려준다.
   * 선독 청크가 아직이더라도 요청 구간만 채워지면 즉시 반환한다.
   */
  async read(
    range: {offset: number; length?: number},
    signal?: AbortSignal
  ): Promise<Uint8Array> {
    const offset = Math.min(Math.max(0, Math.trunc(range.offset)), this.totalSize);
    const remaining = this.totalSize - offset;
    const length =
      range.length == null
        ? remaining
        : Math.min(Math.max(0, Math.trunc(range.length)), remaining);
    if (length === 0) {
      return new Uint8Array(0);
    }

    const first = Math.floor(offset / this.chunkSize);
    const last = Math.floor((offset + length - 1) / this.chunkSize);
    await abortable(this.ensure(first, last), signal);
    signal?.throwIfAborted();

    // 한 청크 안에 들어가면 복사 없이 그 뷰를 그대로 준다.
    if (first === last) {
      const chunk = this.touch(first);
      if (!chunk) {
        throw new Error('Chunk missing after fetch');
      }
      const begin = offset - first * this.chunkSize;
      return chunk.subarray(begin, begin + length);
    }

    const out = new Uint8Array(length);
    let written = 0;
    for (let i = first; i <= last; i += 1) {
      const chunk = this.touch(i);
      if (!chunk) {
        throw new Error('Chunk missing after fetch');
      }
      const chunkStart = i * this.chunkSize;
      const begin = Math.max(0, offset - chunkStart);
      const end = Math.min(chunk.byteLength, offset + length - chunkStart);
      out.set(chunk.subarray(begin, end), written);
      written += end - begin;
    }
    return out;
  }
}
