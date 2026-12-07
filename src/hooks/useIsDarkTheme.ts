import {useEffect, useState} from 'react';

/** 어두운 테마일 때 `<html>` 에 붙는 클래스(theme.css 의 `dark` 변형과 같다). */
const DARK_CLASS = 'dark';

function readDarkClass(): boolean {
  return document.documentElement.classList.contains(DARK_CLASS);
}

/**
 * 현재 적용된 테마가 다크인지만 알려준다.
 *
 * 뷰어는 host 의 테마 설정을 모른다. DOM 에 이미 반영된 결과(`<html class="dark">`)만
 * 읽는다.
 */
export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(readDarkClass);

  useEffect(() => {
    const update = () => setIsDark(readDarkClass());
    // host 의 테마 전환은 html 클래스를 토글하는 것으로 끝난다고 본다 — 클래스만
    // 지켜보면 충분하다.
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    update();
    return () => observer.disconnect();
  }, []);

  return isDark;
}
