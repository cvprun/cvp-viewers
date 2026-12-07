/**
 * 테스트용 `FileSource`. 메모리 바이트를 부분 읽기·전체 읽기·ObjectURL 로
 * 넘겨 주고, 어떤 구간을 몇 번 읽었는지 기록한다.
 *
 * 스토리도 이 대역을 쓴다. 그래서 스파이는 `vitest` 가 아니라 `storybook/test` 의 `fn` 이다 — 브라우저에서
 * `vitest` 를 import 하면 스토리가 `customEqualityTesters` 오류로 깨진다. `fn` 은 vitest 의 `expect` 가
 * 그대로 받는 모의 함수다.
 */

import {fn} from 'storybook/test';

import {SaveAsConflictError, WriteConflictError} from '@/lib/file-source';
import type {DownloadProgress, FileSource} from '@/lib/file-source';

export interface FakeSourceInit {
  name?: string;
  text?: string;
  bytes?: Uint8Array;
  declaredMime?: string;
  objectUrl?: string;
  /** 스트립 썸네일용 직행 주소. 기본은 null(프록시 경로 흉내). */
  previewUrl?: string;
  /** read/readAll/url 이 실패하도록 한다. */
  failWith?: string;
  /** true 면 쓸 수 있는 소스가 된다(`write`·`saveAs` 를 갖는다). */
  writable?: boolean;
  /** `write` 가 이 ETag 를 들고 `WriteConflictError` 를 던진다. */
  writeConflictEtag?: string | null;
  /** `saveAs` 가 이름 충돌로 실패한다. */
  saveAsConflict?: boolean;
  /** 같은 파일의 다른 버전을 흉내 내려면 다르게 준다. 기본은 이름 기반. */
  version?: string;
}

export interface FakeSource extends FileSource {
  reads: {offset: number; length?: number}[];
  /** 저장된 바이트와 옵션. 저장이 실제로 무엇을 넘겼는지 본다. */
  writes: {bytes: Uint8Array; force?: boolean; contentType?: string}[];
  saveAsCalls: {name: string; bytes: Uint8Array}[];
  /** 선적재 호출을 세기 위한 스파이. */
  prefetch: FileSource['prefetch'] & {mock: {calls: unknown[][]}};
  /** 썸네일 주소 요청을 세기 위한 스파이. */
  previewUrl: FileSource['previewUrl'] & {mock: {calls: unknown[][]}};
}

export function makeFakeSource(init: FakeSourceInit = {}): FakeSource {
  const bytes = init.bytes ?? new TextEncoder().encode(init.text ?? '');
  const reads: {offset: number; length?: number}[] = [];
  const writes: FakeSource['writes'] = [];
  const saveAsCalls: FakeSource['saveAsCalls'] = [];
  const name = init.name ?? 'file.bin';

  const source: FakeSource = {
    id: `fake/${name}#${init.version ?? '1'}`,
    locator: `fake/${name}`,
    name,
    path: '',
    size: bytes.byteLength,
    declaredMime: init.declaredMime ?? '',
    reads,
    writes,
    saveAsCalls,

    async read(range: {offset: number; length?: number}) {
      reads.push({...range});
      if (init.failWith) {
        throw new Error(init.failWith);
      }
      const end = range.length == null ? bytes.byteLength : range.offset + range.length;
      return bytes.subarray(range.offset, Math.min(end, bytes.byteLength));
    },

    async readAll(onProgress?: (p: DownloadProgress) => void) {
      if (init.failWith) {
        throw new Error(init.failWith);
      }
      onProgress?.({loaded: bytes.byteLength, total: bytes.byteLength});
      return bytes.slice().buffer as ArrayBuffer;
    },

    async url() {
      if (init.failWith) {
        throw new Error(init.failWith);
      }
      return {url: init.objectUrl ?? 'blob:fake', mode: 'blob' as const};
    },

    previewUrl: fn(async () => init.previewUrl ?? null) as FakeSource['previewUrl'],

    prefetch: fn(async () => {}) as FakeSource['prefetch'],

    dispose: fn(),
  };

  // 쓸 수 없는 소스는 메서드 자체가 없어야 한다 — 셸은 그 유무로 편집 가능
  // 여부를 판단한다.
  if (init.writable) {
    source.write = async (next, options) => {
      writes.push({
        bytes: next,
        force: options?.force,
        contentType: options?.contentType,
      });
      if (init.writeConflictEtag !== undefined && !options?.force) {
        throw new WriteConflictError(init.writeConflictEtag);
      }
      return {etag: '"saved"', size: next.byteLength};
    };
    source.saveAs = async (newName, next) => {
      saveAsCalls.push({name: newName, bytes: next});
      if (init.saveAsConflict) {
        throw new SaveAsConflictError(newName);
      }
      return {etag: '"saved-as"', size: next.byteLength};
    };
  }

  return source;
}
