/**
 * 아카이브(zip · cbz · tar · tgz)를 폴더처럼 다룬다(docs/guides/demo-app.md). 목차는 `@cvprun/viewers/core` 의
 * `openArchive` 가 읽고, 항목마다 `createArchiveEntrySource` 로 소스를 만든다. 같은 항목은 같은 소스를 돌려준다 —
 * 뷰어가 소스의 참조로 다시 그릴지 정한다.
 */
import {
  ArchiveFormatError,
  ArchiveTooLargeError,
  createArchiveEntrySource,
  listDir,
} from '@cvprun/viewers/core';
import type {ArchiveEntry, ArchiveIndex, FileSource} from '@cvprun/viewers/core';

export interface ArchiveItem {
  entry: ArchiveEntry;
  source: FileSource;
}

export interface ArchiveFolderListing {
  /** 바로 아래 폴더의 이름. */
  folders: string[];
  /** 바로 아래 항목. 이름 순이다. */
  files: ArchiveItem[];
}

const byName = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

/** 목차마다 항목 경로 → 소스. 목차가 버려지면 함께 버려진다. */
const sources = new WeakMap<ArchiveIndex, Map<string, FileSource>>();

export function entrySource(
  parent: FileSource,
  index: ArchiveIndex,
  entry: ArchiveEntry
): FileSource {
  let map = sources.get(index);
  if (!map) {
    map = new Map();
    sources.set(index, map);
  }
  let source = map.get(entry.path);
  if (!source) {
    source = createArchiveEntrySource({
      parent,
      index,
      entry,
      path: `${parent.name}!/${entry.path.slice(0, entry.path.length - entry.name.length)}`,
    });
    map.set(entry.path, source);
  }
  return source;
}

/** 아카이브 안의 폴더 하나(`inner` 는 `''` 이거나 `/` 로 끝난다)를 나열한다. */
export function listArchiveFolder(
  parent: FileSource,
  index: ArchiveIndex,
  inner: string
): ArchiveFolderListing {
  const {folders, files} = listDir(index, inner);
  return {
    folders: [...folders].sort(byName.compare),
    files: [...files]
      .sort((a, b) => byName.compare(a.name, b.name))
      .map(entry => ({entry, source: entrySource(parent, index, entry)})),
  };
}

/** 안의 폴더 경로를 한 단계 들어간다. */
export function innerChild(inner: string, folder: string): string {
  return `${inner}${folder}/`;
}

/** 안의 폴더 경로를 한 단계 나온다. 뿌리면 `null`(아카이브 밖으로 나간다). */
export function innerParent(inner: string): string | null {
  if (!inner) return null;
  const trimmed = inner.slice(0, -1);
  const slash = trimmed.lastIndexOf('/');
  return slash < 0 ? '' : trimmed.slice(0, slash + 1);
}

/** 아카이브를 열지 못한 까닭을 문구 키로 가른다. */
export type ArchiveProblem = 'tooLarge' | 'format' | 'other';

export function archiveProblem(error: unknown): ArchiveProblem {
  if (error instanceof ArchiveTooLargeError) return 'tooLarge';
  if (error instanceof ArchiveFormatError) return 'format';
  return 'other';
}
