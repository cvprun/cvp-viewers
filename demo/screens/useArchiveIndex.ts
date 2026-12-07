import {useEffect, useState} from 'react';

import {openArchive} from '@cvprun/viewers/core';
import type {ArchiveIndex, FileSource} from '@cvprun/viewers/core';

import {archiveProblem, type ArchiveProblem} from '~/screens/ArchiveFolder';

export interface ArchiveIndexState {
  index: ArchiveIndex | null;
  /** 열지 못했으면 그 까닭과 원래 글. */
  error: {problem: ArchiveProblem; message: string} | null;
}

/**
 * 아카이브의 목차를 읽는다. 목차는 `core` 가 소스 id 로 기억해 폴더를 오가도 다시 읽지 않는다. 읽는 동안은
 * `index` · `error` 가 모두 `null` 이다.
 */
export function useArchiveIndex(source: FileSource | null): ArchiveIndexState {
  const [state, setState] = useState<{id: string; value: ArchiveIndexState} | null>(
    null
  );
  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    openArchive(source, {signal: controller.signal}).then(
      index => setState({id: source.id, value: {index, error: null}}),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          id: source.id,
          value: {
            index: null,
            error: {
              problem: archiveProblem(error),
              message: error instanceof Error ? error.message : String(error),
            },
          },
        });
      }
    );
    return () => controller.abort();
  }, [source]);
  return source && state?.id === source.id ? state.value : {index: null, error: null};
}
