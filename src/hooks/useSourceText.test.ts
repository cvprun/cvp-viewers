import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {makeFakeSource} from '@/test/fake-source';
import {useSourceText} from '@/hooks/useSourceText';

describe('useSourceText', () => {
  it('reads only the opening window and reports truncation', async () => {
    const source = makeFakeSource({text: 'abcdefghij'});
    const {result} = renderHook(() => useSourceText(source, {initialBytes: 4}));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.text).toBe('abcd');
    expect(result.current.truncated).toBe(true);
    expect(result.current.loadedBytes).toBe(4);
    expect(source.reads).toEqual([{offset: 0, length: 4}]);
  });

  it('never asks for more bytes than the source holds', async () => {
    const source = makeFakeSource({text: 'abc'});
    const {result} = renderHook(() => useSourceText(source, {initialBytes: 1024}));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.text).toBe('abc');
    expect(result.current.truncated).toBe(false);
    expect(source.reads).toEqual([{offset: 0, length: 3}]);
  });

  it('widens the window one step at a time', async () => {
    const source = makeFakeSource({text: 'abcdefghij'});
    const {result} = renderHook(() =>
      useSourceText(source, {initialBytes: 3, stepBytes: 3})
    );
    await waitFor(() => expect(result.current.text).toBe('abc'));

    act(() => result.current.readMore());
    await waitFor(() => expect(result.current.text).toBe('abcdef'));
    expect(result.current.truncated).toBe(true);
  });

  it('reads to the ceiling in one go', async () => {
    const source = makeFakeSource({text: 'abcdefghij'});
    const {result} = renderHook(() =>
      useSourceText(source, {initialBytes: 2, maxBytes: 100})
    );
    await waitFor(() => expect(result.current.text).toBe('ab'));

    act(() => result.current.readAll());
    await waitFor(() => expect(result.current.text).toBe('abcdefghij'));
    expect(result.current.truncated).toBe(false);
  });

  it('never reads past the ceiling', async () => {
    const source = makeFakeSource({text: 'abcdefghij'});
    const {result} = renderHook(() =>
      useSourceText(source, {initialBytes: 2, stepBytes: 10, maxBytes: 5})
    );
    await waitFor(() => expect(result.current.text).toBe('ab'));

    act(() => result.current.readMore());
    await waitFor(() => expect(result.current.text).toBe('abcde'));
    // 상한에 닿았으므로 더 눌러도 창이 넓어지지 않는다.
    act(() => result.current.readMore());
    await waitFor(() => expect(result.current.text).toBe('abcde'));
  });

  it('decodes utf-8 that was cut mid-character without throwing', async () => {
    const full = new TextEncoder().encode('한글');
    const source = makeFakeSource({bytes: full});
    const {result} = renderHook(() =>
      useSourceText(source, {initialBytes: full.byteLength - 1})
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.text.startsWith('한')).toBe(true);
  });

  it('surfaces read failures as an error message', async () => {
    const source = makeFakeSource({text: 'x', failWith: 'boom'});
    const {result} = renderHook(() => useSourceText(source, {initialBytes: 10}));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('boom');
  });

  it('reports not-loading when there is no source', async () => {
    const {result} = renderHook(() => useSourceText(null, {initialBytes: 10}));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.text).toBe('');
  });

  it('resets the window when the source changes', async () => {
    const first = makeFakeSource({name: 'a.txt', text: 'aaaaaaaa'});
    const second = makeFakeSource({name: 'b.txt', text: 'bbbbbbbb'});
    const {result, rerender} = renderHook(
      ({source}) => useSourceText(source, {initialBytes: 2, stepBytes: 2}),
      {initialProps: {source: first}}
    );
    await waitFor(() => expect(result.current.text).toBe('aa'));
    act(() => result.current.readMore());
    await waitFor(() => expect(result.current.text).toBe('aaaa'));

    rerender({source: second});
    await waitFor(() => expect(result.current.text).toBe('bb'));
  });
});
