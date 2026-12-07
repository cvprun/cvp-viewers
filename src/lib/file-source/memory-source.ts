/**
 * 이미 메모리에 있는 바이트를 감싸는 소스.
 *
 * tar.gz 를 풀어 낸 결과, deflate 로 압축된 중첩 아카이브 엔트리처럼 "네트워크가
 * 아니라 이미 손에 있는" 바이트를 뷰어에 같은 계약으로 넘길 때 쓴다.
 */

import type {
  ByteRange,
  DownloadProgress,
  FileSource,
  SourceUrl,
} from '@/lib/file-source/types';

export interface MemorySourceInit {
  id: string;
  name: string;
  path?: string;
  declaredMime?: string;
}

export function createMemorySource(
  bytes: Uint8Array,
  init: MemorySourceInit
): FileSource {
  let objectUrl: string | null = null;

  const clamp = (range: ByteRange) => {
    const offset = Math.min(Math.max(0, Math.trunc(range.offset)), bytes.byteLength);
    const remaining = bytes.byteLength - offset;
    const length =
      range.length == null
        ? remaining
        : Math.min(Math.max(0, Math.trunc(range.length)), remaining);
    return {offset, length};
  };

  return {
    id: init.id,
    name: init.name,
    path: init.path ?? '',
    size: bytes.byteLength,
    declaredMime: init.declaredMime ?? '',

    async read(range: ByteRange): Promise<Uint8Array> {
      const {offset, length} = clamp(range);
      return bytes.subarray(offset, offset + length);
    },

    async readAll(onProgress?: (progress: DownloadProgress) => void) {
      onProgress?.({loaded: bytes.byteLength, total: bytes.byteLength});
      // 뷰어가 버퍼를 소유해도 되도록 복사본을 준다(원본은 다른 소스가 공유 중).
      return bytes.slice().buffer as ArrayBuffer;
    },

    async url(): Promise<SourceUrl> {
      if (!objectUrl) {
        objectUrl = URL.createObjectURL(
          new Blob([bytes.slice() as unknown as BlobPart], {
            type: init.declaredMime || 'application/octet-stream',
          })
        );
      }
      return {url: objectUrl, mode: 'blob'};
    },

    async previewUrl(): Promise<string | null> {
      // 이미 손에 있는 바이트다 — Blob 주소를 만드는 데 드는 값이 없다.
      return (await this.url()).url;
    },

    async prefetch(): Promise<void> {
      // 메모리에 있으니 데울 것이 없다.
    },

    dispose(): void {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    },
  };
}
