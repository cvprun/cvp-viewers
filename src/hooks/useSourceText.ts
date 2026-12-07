/**
 * `FileSource` 의 앞부분을 텍스트로 읽는다. 필요하면 더 읽는다.
 *
 * 텍스트 계열 뷰어(text/json/csv/markdown)는 파일 전체를 받을 이유가 없다 —
 * 화면에 들어가는 만큼만 있으면 된다. 부분 읽기를 쓰면 상한이 "메모리가 버티는
 * 크기"가 아니라 "읽기로 한 크기"가 되고, 10GB 로그도 첫 화면이 바로 표시된다.
 * 뒤가 궁금하면 `readMore()` 로 창을 넓힌다.
 */

import {useCallback, useEffect, useState} from 'react';

import {errorMessage, isAbortError} from '@/lib/errors';
import type {FileSource} from '@/lib/file-source';

export interface SourceText {
  text: string;
  /** 소스가 읽은 양보다 커서 뒤를 잘랐는지. */
  truncated: boolean;
  loading: boolean;
  error: string | null;
  /** 실제로 읽은 바이트 수. */
  loadedBytes: number;
  /** 창을 한 단계 넓힌다. 더 읽을 것이 없으면 아무 일도 하지 않는다. */
  readMore(): void;
  /** 상한까지 한 번에 읽는다. */
  readAll(): void;
}

const NOOP = () => {};

interface State {
  text: string;
  truncated: boolean;
  loading: boolean;
  error: string | null;
  loadedBytes: number;
}

const IDLE: State = {
  text: '',
  truncated: false,
  loading: true,
  error: null,
  loadedBytes: 0,
};

const NO_SOURCE: SourceText = {
  ...IDLE,
  loading: false,
  readMore: NOOP,
  readAll: NOOP,
};

export interface UseSourceTextOptions {
  /** 처음에 읽을 바이트 수. */
  initialBytes: number;
  /** `readMore()` 한 번에 늘리는 바이트 수. 기본은 `initialBytes`. */
  stepBytes?: number;
  /** 아무리 늘려도 넘지 않는 상한. 기본은 무제한. */
  maxBytes?: number;
}

export function useSourceText(
  source: FileSource | null | undefined,
  options: UseSourceTextOptions
): SourceText {
  const {initialBytes, stepBytes = initialBytes, maxBytes} = options;
  const ceiling = maxBytes ?? Number.POSITIVE_INFINITY;

  const [limit, setLimit] = useState(initialBytes);
  const [state, setState] = useState<State>(IDLE);

  // 대상이 바뀌면 창과 읽기 상태를 렌더 중에 되돌린다 — 이펙트에서 동기
  // setState 를 하면 이전 파일의 내용이 한 프레임 남는다.
  const key = `${source?.id ?? ''}:${initialBytes}`;
  const [prevKey, setPrevKey] = useState(key);
  if (prevKey !== key) {
    setPrevKey(key);
    setLimit(initialBytes);
    setState(IDLE);
  }

  useEffect(() => {
    if (!source) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const length = Math.min(source.size, limit, ceiling);
    source
      .read({offset: 0, length}, controller.signal)
      .then(bytes => {
        if (cancelled) {
          return;
        }
        setState({
          // 마지막 문자가 멀티바이트 중간에서 잘렸을 수 있다 — fatal 을 쓰지 않는다.
          text: new TextDecoder().decode(bytes),
          truncated: source.size > bytes.byteLength,
          loading: false,
          error: null,
          loadedBytes: bytes.byteLength,
        });
      })
      .catch((e: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortError(e)) {
          return;
        }
        setState({...IDLE, loading: false, error: errorMessage(e)});
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [source, limit, ceiling]);

  const readMore = useCallback(() => {
    setLimit(prev => Math.min(prev + stepBytes, ceiling));
  }, [stepBytes, ceiling]);

  const readAll = useCallback(() => {
    setLimit(ceiling === Number.POSITIVE_INFINITY ? Number.MAX_SAFE_INTEGER : ceiling);
  }, [ceiling]);

  if (!source) {
    return NO_SOURCE;
  }
  return {...state, readMore, readAll};
}
