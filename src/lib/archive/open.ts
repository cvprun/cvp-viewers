/**
 * 소스 하나를 알맞은 파서로 열어 목차를 돌려준다.
 *
 * 여기서는 확장자로 거르지 않는다 — "이 파일을 폴더로 열 것인가" 라는 판단은
 * `isArchiveName`(목록의 기본 동작)과 뷰어 레지스트리의 점수가 이미 내렸다.
 * 사용자가 굳이 "아카이브로 보기" 를 골랐다면 열어 보고, 아니면 파서가 형식
 * 오류로 답한다.
 */

import type {FileSource} from '@/lib/file-source';
import {getExtension} from '@/lib/viewers/registry';

import {expandGzip} from '@/lib/archive/gzip';
import {
  archiveCacheKey,
  getCachedIndex,
  putCachedIndex,
} from '@/lib/archive/index-cache';
import {openTar} from '@/lib/archive/tar';
import {openZip} from '@/lib/archive/zip';

import type {ArchiveEncoding, ArchiveIndex} from '@/lib/archive/types';

export interface OpenArchiveOptions {
  /** 파일명 인코딩 강제. */
  encoding?: ArchiveEncoding;
  signal?: AbortSignal;
}

/**
 * 어떤 파서로 열지.
 *
 * `tar.gz` 는 gzip 을 벗겨야 TAR 이 보이므로 별도 갈래다. 확장자가 낯설면
 * ZIP 으로 본다 — 가장 흔하고, 아니면 파서가 형식 오류로 답한다.
 */
function formatFor(name: string): 'zip' | 'tar' | 'tgz' {
  const ext = getExtension(name);
  if (ext === 'tgz' || ext === 'gz') {
    return 'tgz';
  }
  return ext === 'tar' ? 'tar' : 'zip';
}

export async function openArchive(
  source: FileSource,
  options: OpenArchiveOptions = {}
): Promise<ArchiveIndex> {
  const key = archiveCacheKey(source.id, options.encoding);
  const cached = getCachedIndex(key);
  if (cached) {
    return cached;
  }

  const format = formatFor(source.name);
  let index: ArchiveIndex;
  if (format === 'zip') {
    index = await openZip(source, {encoding: options.encoding}, options.signal);
  } else if (format === 'tar') {
    index = await openTar(source, options.signal);
  } else {
    // gzip 은 부분 읽기가 통하지 않는다 — 통째로 풀고 나서야 TAR 이 보인다.
    const expanded = await expandGzip(source, {signal: options.signal});
    index = await openTar(expanded, options.signal);
  }
  putCachedIndex(key, index);
  return index;
}
