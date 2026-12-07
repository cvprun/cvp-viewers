/**
 * 데모 앱의 메모리 파일 트리(docs/guides/demo-app.md). 서버 · 저장소가 없다. 새로 고치면 사라진다. 상태는 바꿀
 * 때마다 새 객체로 갈아 끼운다(`useSyncExternalStore` 가 참조로 바뀜을 안다).
 */
import {useSyncExternalStore} from 'react';

import {clearArchiveCache, createBlobSource} from '@cvprun/viewers/core';
import type {FileSource, ViewerId, ViewerPreference} from '@cvprun/viewers/core';

export interface Store<S> {
  getState(): S;
  setState(update: (state: S) => S): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(update) {
      const next = update(state);
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 트리의 파일 하나. 경로는 `/` 로 가른 상대 경로다(`photos/2024/a.png`). */
export interface DemoFile {
  path: string;
  name: string;
  size: number;
  file: File;
  source: FileSource;
}

/** 지금 보는 자리. 아카이브 안이면 그 아카이브 파일의 경로와 안의 폴더(`''` 이거나 `/` 로 끝난다)다. */
export interface DemoLocation {
  folder: string;
  archive: {path: string; inner: string} | null;
}

export interface DemoState {
  /** 경로 → 파일. */
  files: Readonly<Record<string, DemoFile>>;
  location: DemoLocation;
  /** "이 종류의 기본 뷰어로 설정" 의 규칙. 모두 지워도 남는다. */
  preferences: readonly ViewerPreference[];
}

export const ROOT: DemoLocation = {folder: '', archive: null};

export const EMPTY_STATE: DemoState = {files: {}, location: ROOT, preferences: []};

/** 앱이 쓰는 하나뿐인 스토어. 시험은 `createStore` 로 따로 만든다. */
export const demoStore = createStore<DemoState>(EMPTY_STATE);

export function useDemoState(store: Store<DemoState> = demoStore): DemoState {
  return useSyncExternalStore(store.subscribe, store.getState);
}

/**
 * 경로를 다듬는다: 앞뒤 `/` 를 떼고, 빈 마디 · `.` 를 지우고, `..` 는 버린다(놓은 자리 밖으로 나가지 않는다).
 */
export function normalizePath(path: string): string {
  return path
    .replaceAll('\\', '/')
    .split('/')
    .filter(part => part !== '' && part !== '.' && part !== '..')
    .join('/');
}

function parentOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

let sourceSerial = 0;

/** 같은 경로에 다시 놓으면 다른 소스가 된다 — 뷰어 · 아카이브 목차의 캐시가 이전 바이트를 쓰지 않는다. */
function demoFile(path: string, file: File): DemoFile {
  const name = path.slice(path.lastIndexOf('/') + 1);
  sourceSerial += 1;
  return {
    path,
    name,
    size: file.size,
    file,
    source: createBlobSource(file, {
      id: `demo:${sourceSerial}:${path}`,
      name,
      path: parentOf(path),
      declaredMime: file.type,
    }),
  };
}

/** 파일을 더한다. 같은 경로가 있으면 바꾼다. 더한 수와 바꾼 수를 함께 돌려준다. */
export function addFiles(
  state: DemoState,
  incoming: readonly {path: string; file: File}[]
): {state: DemoState; added: number; replaced: number} {
  const files = {...state.files};
  let added = 0;
  let replaced = 0;
  for (const {path, file} of incoming) {
    const clean = normalizePath(path);
    if (!clean) continue;
    const previous = files[clean];
    if (previous) {
      previous.source.dispose();
      replaced += 1;
    } else {
      added += 1;
    }
    files[clean] = demoFile(clean, file);
  }
  return {state: added + replaced > 0 ? {...state, files} : state, added, replaced};
}

/** 놓은 파일을 모두 지우고 뿌리로 돌아간다. 기본 뷰어 규칙은 남긴다. */
export function clearAll(state: DemoState): DemoState {
  for (const file of Object.values(state.files)) file.source.dispose();
  clearArchiveCache();
  return {...EMPTY_STATE, preferences: state.preferences};
}

export function setLocation(state: DemoState, location: DemoLocation): DemoState {
  return {...state, location};
}

const byName = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

export interface FolderListing {
  /** 바로 아래 폴더의 이름. 이름 순이다. */
  folders: string[];
  /** 바로 아래 파일. 이름 순이다. */
  files: DemoFile[];
}

/** 폴더 하나를 나열한다(폴더 먼저, 이름 순). 폴더는 그 아래에 파일이 있을 때만 있다. */
export function listFolder(state: DemoState, folder: string): FolderListing {
  const prefix = folder ? `${folder}/` : '';
  const folders = new Set<string>();
  const files: DemoFile[] = [];
  for (const file of Object.values(state.files)) {
    if (!file.path.startsWith(prefix)) continue;
    const rest = file.path.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash < 0) files.push(file);
    else folders.add(rest.slice(0, slash));
  }
  return {
    folders: [...folders].sort(byName.compare),
    files: files.sort((a, b) => byName.compare(a.name, b.name)),
  };
}

/** 그 폴더에 무엇이든 있는가(뿌리는 늘 있다). */
export function folderExists(state: DemoState, folder: string): boolean {
  if (!folder) return true;
  const prefix = `${folder}/`;
  return Object.keys(state.files).some(path => path.startsWith(prefix));
}

/** 기본 뷰어 규칙을 둔다. 같은 종류(`matchKind` · `pattern`)의 규칙은 바꾼다. */
export function setPreference(
  state: DemoState,
  matchKind: ViewerPreference['matchKind'],
  pattern: string,
  viewerId: ViewerId
): DemoState {
  const preferences = [
    ...state.preferences.filter(
      rule => !(rule.matchKind === matchKind && rule.pattern === pattern)
    ),
    {matchKind, pattern, viewerId},
  ];
  return {...state, preferences};
}
