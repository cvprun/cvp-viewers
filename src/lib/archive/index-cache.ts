/**
 * 아카이브 목차 캐시.
 *
 * 목차를 읽는 데는 요청이 몇 번 든다(꼬리 + 중앙 디렉토리). 폴더를 오갈 때마다
 * 다시 읽으면 R2 의 요청 수 과금에 그대로 얹힌다. 같은 바이트를 가리키는 동안만
 * 재사용하도록 소스 id 를 키로 쓴다.
 */

import type {ArchiveIndex} from '@/lib/archive/types';

const MAX_ENTRIES = 8;

const cache = new Map<string, ArchiveIndex>();

export function archiveCacheKey(sourceId: string, encoding?: string): string {
  return encoding ? `${sourceId}#${encoding}` : sourceId;
}

export function getCachedIndex(key: string): ArchiveIndex | undefined {
  const hit = cache.get(key);
  if (hit) {
    // LRU: 다시 넣어 최근 사용으로 만든다.
    cache.delete(key);
    cache.set(key, hit);
  }
  return hit;
}

export function putCachedIndex(key: string, index: ArchiveIndex): void {
  cache.delete(key);
  cache.set(key, index);
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next();
    if (oldest.done) {
      break;
    }
    cache.delete(oldest.value);
  }
}

export function clearArchiveCache(): void {
  cache.clear();
}
