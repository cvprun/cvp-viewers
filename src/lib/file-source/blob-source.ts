/**
 * 브라우저 손 안의 `Blob`(선택한 파일)을 감싸는 소스.
 *
 * 업로드 위저드가 사용자가 고른 ZIP 을 풀지 않고 목차만 읽을 때 쓴다 — 부분
 * 읽기가 `Blob.slice` 라 수 GB 아카이브도 필요한 바이트만 메모리에 올린다.
 */

import type {
  ByteRange,
  DownloadProgress,
  FileSource,
  SourceUrl,
} from '@/lib/file-source/types';

export interface BlobSourceInit {
  id: string;
  name: string;
  path?: string;
  declaredMime?: string;
}

/**
 * Blob 전체를 바이트로 읽는다. `Blob.arrayBuffer` 가 없는 환경(구형 jsdom)은
 * `FileReader` 로 대신한다.
 */
export function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer().then(buffer => new Uint8Array(buffer));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/** Blob 전체를 UTF-8 문자열로 읽는다(`readBlobBytes` 와 같은 폴백). */
export function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

export function createBlobSource(blob: Blob, init: BlobSourceInit): FileSource {
  let objectUrl: string | null = null;

  const clamp = (range: ByteRange) => {
    const offset = Math.min(Math.max(0, Math.trunc(range.offset)), blob.size);
    const remaining = blob.size - offset;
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
    size: blob.size,
    declaredMime: init.declaredMime ?? blob.type ?? '',

    async read(range: ByteRange): Promise<Uint8Array> {
      const {offset, length} = clamp(range);
      if (length === 0) {
        return new Uint8Array(0);
      }
      return readBlobBytes(blob.slice(offset, offset + length));
    },

    async readAll(onProgress?: (progress: DownloadProgress) => void) {
      const bytes = await readBlobBytes(blob);
      onProgress?.({loaded: bytes.byteLength, total: bytes.byteLength});
      return bytes.buffer as ArrayBuffer;
    },

    async url(): Promise<SourceUrl> {
      if (!objectUrl) {
        objectUrl = URL.createObjectURL(blob);
      }
      return {url: objectUrl, mode: 'blob'};
    },

    async previewUrl(): Promise<string | null> {
      // 이미 손에 있는 바이트다 — Blob 주소를 만드는 데 드는 값이 없다.
      return (await this.url()).url;
    },

    async prefetch(): Promise<void> {
      // 로컬 파일이라 데울 것이 없다.
    },

    dispose(): void {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    },
  };
}
