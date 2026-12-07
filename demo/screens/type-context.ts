/**
 * 뷰어에 줄 종류 판정(`typeContext`): 이름 · 선언된 타입에 앞 바이트의 스니핑을 더한다. 이름이 틀렸거나 타입이 비어
 * 있어도(`data.bin` 인 PNG) 맞는 뷰어가 열린다. 소스 id 로 기억해 같은 파일을 다시 읽지 않는다.
 */
import {useEffect, useState} from 'react';

import {
  fileTypeContext,
  getPreviewMime,
  SNIFF_HEAD_BYTES,
  sniffMime,
} from '@cvprun/viewers/core';
import type {FileSource, FileTypeContext} from '@cvprun/viewers/core';

const cache = new Map<string, Promise<FileTypeContext>>();

/** 소스의 종류 판정. 앞 바이트를 읽지 못하면(암호화된 항목 등) 스니핑 없이 판정한다. */
export function typeContextOf(source: FileSource): Promise<FileTypeContext> {
  let task = cache.get(source.id);
  if (!task) {
    const base = (sniffedMime: string | null) =>
      fileTypeContext(source.name, getPreviewMime(source.name, source.declaredMime), {
        sniffedMime,
        size: source.size,
      });
    task = (
      source.unsupportedReason
        ? Promise.resolve(null)
        : source
            .read({offset: 0, length: SNIFF_HEAD_BYTES})
            .then(sniffMime)
            .catch(() => null)
    ).then(base);
    cache.set(source.id, task);
  }
  return task;
}

/** 소스의 종류 판정. 읽는 동안은 `null` 이다. */
export function useTypeContext(source: FileSource | null): FileTypeContext | null {
  const [state, setState] = useState<{id: string; ctx: FileTypeContext} | null>(null);
  useEffect(() => {
    if (!source) return;
    let live = true;
    void typeContextOf(source).then(ctx => {
      if (live) setState({id: source.id, ctx});
    });
    return () => {
      live = false;
    };
  }, [source]);
  return source && state?.id === source.id ? state.ctx : null;
}
