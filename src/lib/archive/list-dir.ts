/**
 * 아카이브 인덱스를 폴더 한 단계씩 보여 주기 위한 목록 계산.
 *
 * ZIP·TAR 모두 디렉토리 엔트리를 반드시 담지는 않는다 — `a/b/c.png` 하나만
 * 들어 있는 아카이브도 흔하다. 그래서 경로에서 **암시적 디렉토리**를 만들어
 * 낸다. 그러지 않으면 폴더로 들어갈 수 없는 아카이브가 생긴다.
 */

import type {ArchiveEntry, ArchiveIndex} from '@/lib/archive/types';

export interface ArchiveListing {
  folders: string[];
  files: ArchiveEntry[];
}

/** `inner` 는 빈 문자열(루트)이거나 `/` 로 끝나는 경로. */
export function listDir(index: ArchiveIndex, inner: string): ArchiveListing {
  const prefix = inner && !inner.endsWith('/') ? `${inner}/` : inner;
  const folders = new Set<string>();
  const files: ArchiveEntry[] = [];

  for (const entry of index.entries) {
    if (!entry.path.startsWith(prefix)) {
      continue;
    }
    const rest = entry.path.slice(prefix.length);
    if (!rest) {
      continue;
    }
    const slash = rest.indexOf('/');
    if (slash === -1) {
      if (entry.dir) {
        folders.add(rest);
      } else {
        files.push(entry);
      }
    } else {
      folders.add(rest.slice(0, slash));
    }
  }

  return {
    folders: [...folders].sort((a, b) => a.localeCompare(b)),
    files,
  };
}

/** 아카이브 안의 한 경로가 존재하는 디렉토리인지. */
export function hasDir(index: ArchiveIndex, inner: string): boolean {
  if (!inner) {
    return true;
  }
  const prefix = inner.endsWith('/') ? inner : `${inner}/`;
  return index.entries.some(entry => entry.path.startsWith(prefix));
}
