import {useEffect, useState} from 'react';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * 적용된 테마가 다크인가. `theme.css` 의 `dark` 변형과 같은 규칙이다: `<html>` 이 `.dark` 면 다크, `.light` 면
 * 라이트이고, 둘 다 없으면 OS 설정을 따른다.
 */
function readDark(): boolean {
  const classes = document.documentElement.classList;
  if (classes.contains('dark')) return true;
  if (classes.contains('light')) return false;
  return (
    typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
  );
}

/**
 * 현재 적용된 테마가 다크인지만 알려준다.
 *
 * 뷰어는 host 의 테마 설정을 모른다. DOM 에 이미 반영된 결과(`<html>` 의 클래스와 OS 설정)만 읽는다.
 */
export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(readDark);

  useEffect(() => {
    const update = () => setIsDark(readDark());
    // host 의 테마 전환은 html 클래스를 토글하는 것으로 끝난다. 클래스가 없을 때(시스템)는 OS 설정이 바뀌면
    // 미디어 질의가 알린다.
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    const media =
      typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
    media?.addEventListener?.('change', update);
    update();
    return () => {
      observer.disconnect();
      media?.removeEventListener?.('change', update);
    };
  }, []);

  return isDark;
}
