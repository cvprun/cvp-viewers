/**
 * 아카이브 엔트리 하나를 `FileSource` 로 감싼다.
 *
 * 이 어댑터가 있어서 뷰어는 "폴더 안 파일" 과 "아카이브 안 엔트리" 를 구분하지
 * 않는다. 무압축 엔트리는 부모 아카이브의 부분 읽기로 그대로 위임하므로,
 * 300MB CBZ 안의 이미지 한 장도 그 장만큼만 받는다.
 */

import {getPreviewMime} from '@/lib/file-preview';
import type {
  ByteRange,
  DownloadProgress,
  FileSource,
  SourceUrl,
} from '@/lib/file-source';

import {resolveDataOffset} from '@/lib/archive/zip';

import type {ArchiveEntry, ArchiveIndex} from '@/lib/archive/types';

/** deflate 엔트리를 메모리에 푸는 상한. */
export const ENTRY_INFLATE_LIMIT = 256 * 1024 * 1024;

export interface ArchiveEntrySourceInit {
  parent: FileSource;
  index: ArchiveIndex;
  entry: ArchiveEntry;
  /** 표시용 경로(`photos.zip!/inner/`). */
  path?: string;
}

/**
 * raw deflate 를 브라우저 기본 기능으로 푼다.
 *
 * `Blob.stream()` 을 거치지 않고 압축 스트림에 직접 써 넣는다 — 사본을 하나 덜
 * 만들고, jsdom 처럼 Blob 스트림 구현이 다른 환경에서도 같은 경로를 탄다.
 */
async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  void writer.write(compressed as Uint8Array<ArrayBuffer>);
  void writer.close();
  const buffer = await new Response(stream.readable).arrayBuffer();
  return new Uint8Array(buffer);
}

function clamp(range: ByteRange, total: number) {
  const offset = Math.min(Math.max(0, Math.trunc(range.offset)), total);
  const remaining = total - offset;
  const length =
    range.length == null
      ? remaining
      : Math.min(Math.max(0, Math.trunc(range.length)), remaining);
  return {offset, length};
}

export function createArchiveEntrySource(init: ArchiveEntrySourceInit): FileSource {
  const {parent, index, entry} = init;
  let objectUrl: string | null = null;
  /** deflate 엔트리는 한 번 풀어 두고 재사용한다. */
  let inflated: Promise<Uint8Array> | null = null;

  const dataOffset = async (signal?: AbortSignal) =>
    index.format === 'zip'
      ? resolveDataOffset(parent, entry, signal)
      : (entry.dataOffset ?? 0);

  const whole = async (signal?: AbortSignal): Promise<Uint8Array> => {
    if (entry.storage === 'unsupported') {
      throw new Error('Unsupported compression method');
    }
    if (entry.storage === 'stored') {
      const offset = await dataOffset(signal);
      return parent.read({offset, length: entry.size}, signal);
    }
    if (entry.size > ENTRY_INFLATE_LIMIT) {
      throw new Error('Entry is too large to expand in memory');
    }
    if (!inflated) {
      inflated = (async () => {
        const offset = await dataOffset(signal);
        const compressed = await parent.read(
          {offset, length: entry.compressedSize},
          signal
        );
        return inflateRaw(compressed);
      })();
    }
    return inflated;
  };

  return {
    id: `${parent.id}!/${entry.path}`,
    name: entry.name,
    path: init.path ?? '',
    size: entry.size,
    declaredMime: getPreviewMime(entry.name, ''),
    unsupportedReason:
      entry.storage === 'unsupported'
        ? entry.encrypted
          ? ('encrypted' as const)
          : ('compression' as const)
        : undefined,

    async read(range: ByteRange, signal?: AbortSignal): Promise<Uint8Array> {
      const {offset, length} = clamp(range, entry.size);
      if (length === 0) {
        return new Uint8Array(0);
      }
      if (entry.storage === 'stored') {
        // 부모의 부분 읽기로 그대로 위임한다 — 이 엔트리 때문에 아카이브를
        // 통째로 받는 일이 없다.
        const base = await dataOffset(signal);
        return parent.read({offset: base + offset, length}, signal);
      }
      const bytes = await whole(signal);
      return bytes.subarray(offset, offset + length);
    },

    async readAll(
      onProgress?: (progress: DownloadProgress) => void,
      signal?: AbortSignal
    ): Promise<ArrayBuffer> {
      const bytes = await whole(signal);
      onProgress?.({loaded: bytes.byteLength, total: bytes.byteLength});
      return bytes.slice().buffer as ArrayBuffer;
    },

    async url(): Promise<SourceUrl> {
      if (!objectUrl) {
        const bytes = await whole();
        objectUrl = URL.createObjectURL(
          new Blob([bytes.slice() as unknown as BlobPart], {
            type: getPreviewMime(entry.name, '') || 'application/octet-stream',
          })
        );
      }
      return {url: objectUrl, mode: 'blob'};
    },

    async previewUrl(): Promise<string | null> {
      // 엔트리는 부모에서 꺼내야 주소가 생긴다 — 목록에 늘어놓고 부를 값이 아니다.
      return null;
    },

    async prefetch(): Promise<void> {
      // 부모 아카이브의 청크 캐시가 이미 앞뒤를 데워 둔다.
    },

    dispose(): void {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
      inflated = null;
    },
  };
}
