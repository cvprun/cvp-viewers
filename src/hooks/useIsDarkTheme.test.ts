import {act, renderHook, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {useIsDarkTheme} from '@/hooks/useIsDarkTheme';

afterEach(async () => {
  // 클래스를 떼면 아직 붙어 있는 훅이 MutationObserver 로 갱신한다 — act 안에서 비운다.
  await act(async () => {
    document.documentElement.classList.remove('dark', 'light');
  });
  vi.restoreAllMocks();
});

/** OS 설정이 다크인 것처럼 `matchMedia` 를 바꾼다. */
function prefersDark(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    query =>
      ({
        matches,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList
  );
}

describe('useIsDarkTheme', () => {
  it('reports the theme already applied to the document', () => {
    document.documentElement.classList.add('dark');
    const {result} = renderHook(() => useIsDarkTheme());
    expect(result.current).toBe(true);
  });

  it('reports light when the dark class is absent', () => {
    const {result} = renderHook(() => useIsDarkTheme());
    expect(result.current).toBe(false);
  });

  it('follows a later theme switch', async () => {
    const {result} = renderHook(() => useIsDarkTheme());
    expect(result.current).toBe(false);

    // MutationObserver 는 마이크로태스크로 알리므로 비동기 act 로 그 갱신까지 비운다.
    await act(async () => {
      document.documentElement.classList.add('dark');
    });
    await waitFor(() => expect(result.current).toBe(true));

    await act(async () => {
      document.documentElement.classList.remove('dark');
    });
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('works without a theme provider', () => {
    // 차트 컴포넌트가 테마 Provider 없이 색을 고를 수 있어야 한다.
    expect(() => renderHook(() => useIsDarkTheme())).not.toThrow();
  });

  it('follows the OS setting when no theme class is set (system)', () => {
    prefersDark(true);
    const {result} = renderHook(() => useIsDarkTheme());
    expect(result.current).toBe(true);
  });

  it('prefers an explicit light class over a dark OS setting', () => {
    prefersDark(true);
    document.documentElement.classList.add('light');
    const {result} = renderHook(() => useIsDarkTheme());
    expect(result.current).toBe(false);
  });
});
