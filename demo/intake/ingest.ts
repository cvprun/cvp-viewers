/**
 * 놓거나 고른 파일 · 폴더를 트리에 넣는다(docs/guides/demo-app.md). 폴더를 놓으면 그 폴더부터의 상대 경로를 지킨다.
 * 아카이브 안을 보고 있으면 그 아카이브가 있는 폴더에, 아니면 지금 폴더에 넣는다.
 */
import type {DroppedFile} from '~/chrome/files';
import {addFiles, normalizePath, type DemoState} from '~/store/tree';

export interface IngestResult {
  state: DemoState;
  /** 새로 생긴 파일 수. */
  added: number;
  /** 같은 경로에 있던 것을 바꾼 수. */
  replaced: number;
}

/** 놓은 것의 경로를 지금 폴더 아래로 옮긴다. */
export function placeUnder(
  folder: string,
  dropped: readonly DroppedFile[]
): DroppedFile[] {
  const base = normalizePath(folder);
  return dropped
    .map(({path, file}) => {
      const clean = normalizePath(path) || normalizePath(file.name);
      return {path: base && clean ? `${base}/${clean}` : clean, file};
    })
    .filter(item => item.path !== '');
}

/** 놓은 파일을 넣는다. 빈 폴더만 놓았으면 아무것도 바뀌지 않는다(`added` · `replaced` 가 0). */
export function ingest(
  state: DemoState,
  dropped: readonly DroppedFile[]
): IngestResult {
  // 아카이브 안에는 넣을 수 없다. 그 아카이브가 놓인 폴더에 넣는다.
  return addFiles(state, placeUnder(state.location.folder, dropped));
}
