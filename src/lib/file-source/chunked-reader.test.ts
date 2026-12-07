import {describe, expect, it, vi} from 'vitest';

import {ChunkedReader, type RangeResponse} from '@/lib/file-source/chunked-reader';

const CHUNK = 16;

function makeBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) {
    bytes[i] = i % 251;
  }
  return bytes;
}

interface FetcherOptions {
  /** true 면 Range 를 무시하고 전체를 준다(200 응답 흉내). */
  ignoreRange?: boolean;
  /** 요청마다 해소를 붙잡아 동시성을 관찰할 수 있게 한다. */
  gate?: () => Promise<void>;
}

function makeFetcher(bytes: Uint8Array, options: FetcherOptions = {}) {
  const calls: {offset: number; length: number}[] = [];
  let active = 0;
  let peak = 0;

  const fetcher = async (
    range: {offset: number; length: number},
    signal?: AbortSignal
  ): Promise<RangeResponse> => {
    calls.push({...range});
    active += 1;
    peak = Math.max(peak, active);
    try {
      if (options.gate) {
        await options.gate();
      } else {
        await Promise.resolve();
      }
      signal?.throwIfAborted();
      if (options.ignoreRange) {
        return {data: bytes, totalSize: bytes.byteLength, partial: false};
      }
      return {
        data: bytes.subarray(range.offset, range.offset + range.length),
        totalSize: bytes.byteLength,
        partial: true,
      };
    } finally {
      active -= 1;
    }
  };

  return {
    fetcher,
    calls,
    get peak() {
      return peak;
    },
  };
}

describe('ChunkedReader', () => {
  it('aligns reads to chunk boundaries and returns the exact requested bytes', async () => {
    const bytes = makeBytes(100);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    const out = await reader.read({offset: 5, length: 7});
    expect([...out]).toEqual([...bytes.subarray(5, 12)]);
    // 5..11 은 첫 청크(0..15) 하나로 덮인다.
    expect(calls).toEqual([{offset: 0, length: CHUNK}]);
  });

  it('clamps ranges that run past the end of the object', async () => {
    const bytes = makeBytes(20);
    const {fetcher} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {chunkSize: CHUNK});

    const out = await reader.read({offset: 18, length: 999});
    expect([...out]).toEqual([...bytes.subarray(18, 20)]);
    expect(await reader.read({offset: 50, length: 4})).toHaveLength(0);
  });

  it('reads to the end when length is omitted', async () => {
    const bytes = makeBytes(40);
    const {fetcher} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {chunkSize: CHUNK});

    const out = await reader.read({offset: 30});
    expect([...out]).toEqual([...bytes.subarray(30)]);
  });

  it('merges adjacent missing chunks into a single request', async () => {
    const bytes = makeBytes(100);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    await reader.read({offset: 0, length: 60});
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({offset: 0, length: 64});
  });

  it('serves later reads from cache without touching the network', async () => {
    const bytes = makeBytes(100);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    await reader.read({offset: 0, length: 32});
    const before = calls.length;
    const out = await reader.read({offset: 4, length: 20});
    expect([...out]).toEqual([...bytes.subarray(4, 24)]);
    expect(calls).toHaveLength(before);
  });

  it('shares one request between overlapping concurrent reads', async () => {
    const bytes = makeBytes(100);
    let release = () => {};
    const gate = () =>
      new Promise<void>(resolve => {
        release = resolve;
      });
    const {fetcher, calls} = makeFetcher(bytes, {gate});
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    const first = reader.read({offset: 0, length: 20});
    const second = reader.read({offset: 8, length: 20});
    release();
    const [a, b] = await Promise.all([first, second]);

    expect([...a]).toEqual([...bytes.subarray(0, 20)]);
    expect([...b]).toEqual([...bytes.subarray(8, 28)]);
    expect(calls).toHaveLength(1);
  });

  it('prefetches forward chunks without blocking the requested range', async () => {
    const bytes = makeBytes(100);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 1,
    });

    await reader.read({offset: 0, length: 4});
    // 요청 청크 + 선독 청크가 한 요청으로 합쳐진다.
    expect(calls).toEqual([{offset: 0, length: 32}]);

    // 두 번째 읽기는 선독으로 이미 받아 둔 청크라 다시 받지 않는다 —
    // 새 요청이 있다면 그 다음 청크(선독)뿐이다.
    await reader.read({offset: 16, length: 4});
    expect(calls).toEqual([
      {offset: 0, length: 32},
      {offset: 32, length: 16},
    ]);
  });

  it('caches the whole object and stops fetching when the server ignores Range', async () => {
    const bytes = makeBytes(100);
    const {fetcher, calls} = makeFetcher(bytes, {ignoreRange: true});
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    await reader.read({offset: 0, length: 4});
    expect(calls).toHaveLength(1);

    const tail = await reader.read({offset: 90, length: 10});
    expect([...tail]).toEqual([...bytes.subarray(90, 100)]);
    expect(calls).toHaveLength(1);
  });

  it('evicts least recently used chunks past the cache budget', async () => {
    const bytes = makeBytes(160);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
      // 두 청크만 담기는 예산.
      maxCacheBytes: CHUNK * 2,
    });

    await reader.read({offset: 0, length: 4}); // chunk 0
    await reader.read({offset: 16, length: 4}); // chunk 1
    await reader.read({offset: 32, length: 4}); // chunk 2 → chunk 0 퇴거
    const beforeRefetch = calls.length;

    await reader.read({offset: 0, length: 4});
    expect(calls.length).toBe(beforeRefetch + 1);
  });

  it('never runs more than the configured number of requests at once', async () => {
    const bytes = makeBytes(16 * 20);
    const gates: (() => void)[] = [];
    const gate = () =>
      new Promise<void>(resolve => {
        gates.push(resolve);
      });
    const probe = makeFetcher(bytes, {gate});
    const reader = new ChunkedReader(probe.fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
      concurrency: 2,
    });

    // 서로 떨어진 청크 6개를 동시에 요구한다.
    const reads = [0, 2, 4, 6, 8, 10].map(i =>
      reader.read({offset: i * CHUNK * 2, length: 4})
    );
    await Promise.resolve();
    await Promise.resolve();
    // 게이트를 모두 풀어 준다(늦게 등록되는 것까지).
    for (let i = 0; i < 20; i += 1) {
      gates.splice(0).forEach(release => release());
      await Promise.resolve();
    }
    await Promise.all(reads);

    expect(probe.peak).toBeLessThanOrEqual(2);
  });

  it('propagates abort signals', async () => {
    const bytes = makeBytes(100);
    const {fetcher} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {chunkSize: CHUNK});
    const controller = new AbortController();
    controller.abort();

    await expect(
      reader.read({offset: 0, length: 4}, controller.signal)
    ).rejects.toThrow();
  });

  it('keeps a shared request alive when one consumer aborts', async () => {
    // StrictMode 의 이펙트 재실행 모양: 첫 실행이 정리되며 취소하고, 두 번째
    // 실행이 같은 구간을 다시 읽는다. 진행 중이던 요청을 첫 소비자의 신호로
    // 끊으면 두 번째 읽기까지 AbortError 로 실패한다.
    const bytes = makeBytes(100);
    const gates: (() => void)[] = [];
    const {fetcher, calls} = makeFetcher(bytes, {
      gate: () => new Promise<void>(resolve => gates.push(resolve)),
    });
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {chunkSize: CHUNK});

    const first = new AbortController();
    const firstOutcome = reader
      .read({offset: 0, length: 4}, first.signal)
      .then(() => 'resolved')
      .catch(() => 'aborted');
    await Promise.resolve();

    first.abort();
    const second = new AbortController();
    const secondRead = reader.read({offset: 0, length: 4}, second.signal);

    for (let i = 0; i < 20; i += 1) {
      gates.splice(0).forEach(release => release());
      await Promise.resolve();
    }

    expect(await secondRead).toEqual(bytes.subarray(0, 4));
    expect(await firstOutcome).toBe('aborted');
    // 두 소비자가 요청 하나를 나눠 썼다.
    expect(calls).toHaveLength(1);
  });

  it('clear() drops the cache so the next read refetches', async () => {
    const bytes = makeBytes(100);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    await reader.read({offset: 0, length: 4});
    reader.clear();
    await reader.read({offset: 0, length: 4});
    expect(calls).toHaveLength(2);
  });

  it('reports cache statistics', async () => {
    const bytes = makeBytes(100);
    const {fetcher} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: CHUNK,
      readAhead: 0,
    });

    await reader.read({offset: 0, length: 4});
    await reader.read({offset: 0, length: 4});
    expect(reader.stats.requests).toBe(1);
    expect(reader.stats.hits).toBe(1);
    expect(reader.stats.misses).toBe(1);
  });
});

describe('ChunkedReader with a real-world sized object', () => {
  it('does not read the whole object to answer a small head request', async () => {
    const bytes = makeBytes(4096);
    const {fetcher, calls} = makeFetcher(bytes);
    const reader = new ChunkedReader(fetcher, bytes.byteLength, {
      chunkSize: 1024,
      readAhead: 0,
    });

    const spy = vi.fn();
    await reader.read({offset: 0, length: 16}).then(spy);
    expect(spy).toHaveBeenCalled();
    expect(calls).toEqual([{offset: 0, length: 1024}]);
  });
});
