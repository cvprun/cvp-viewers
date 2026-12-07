/**
 * gzip 으로 감싼 TAR(`tar.gz` · `tgz`).
 *
 * gzip 스트림은 오프셋으로 자를 수 없다 — 뒤쪽 한 조각을 보려면 앞을 전부
 * 풀어야 한다. 그래서 여기만은 "필요한 만큼만" 이 성립하지 않고, 메모리에
 * 통째로 푼다. 그러니 상한이 필요하다: 넘으면 열지 않고 사정을 말한다.
 */

import {createMemorySource} from '@/lib/file-source';
import type {DownloadProgress, FileSource} from '@/lib/file-source';

import {ArchiveTooLargeError} from '@/lib/archive/types';

/** 메모리에 풀어도 되는 압축 파일의 최대 크기. */
export const GZIP_SIZE_LIMIT = 256 * 1024 * 1024;

/** gzip 스트림을 풀어 바이트로 만든다. */
export async function gunzip(compressed: ArrayBuffer): Promise<Uint8Array> {
  const stream = new DecompressionStream('gzip');
  const writer = stream.writable.getWriter();
  void writer.write(new Uint8Array(compressed));
  void writer.close();
  const buffer = await new Response(stream.readable).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * `tar.gz` 를 풀어 TAR 을 담은 메모리 소스로 바꾼다.
 *
 * @throws {ArchiveTooLargeError} 압축 파일이 상한을 넘을 때.
 */
export async function expandGzip(
  source: FileSource,
  options: {
    limit?: number;
    onProgress?: (progress: DownloadProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<FileSource> {
  const limit = options.limit ?? GZIP_SIZE_LIMIT;
  if (source.size > limit) {
    throw new ArchiveTooLargeError(source.size, limit);
  }

  const compressed = await source.readAll(options.onProgress, options.signal);
  const bytes = await gunzip(compressed);

  return createMemorySource(bytes, {
    // 압축을 벗긴 이름으로 두어야 뒤이은 포맷 판정이 tar 를 본다.
    id: `${source.id}#gunzip`,
    name: source.name.replace(/\.t?gz$/i, '').replace(/\.tar$/i, '') + '.tar',
    path: source.path,
    declaredMime: 'application/x-tar',
  });
}
