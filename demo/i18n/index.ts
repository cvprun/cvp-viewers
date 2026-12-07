import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import {initReactI18next} from 'react-i18next';

import {viewersI18n} from '@cvprun/viewers';

import en from '~/i18n/locales/en.json';
import ko from '~/i18n/locales/ko.json';

/** 데모 앱의 문구 네임스페이스. 뷰어의 문구는 뷰어 묶음(`viewersI18n`)이 자기 네임스페이스로 가진다. */
export const DEMO_NS = 'demo';

export const SUPPORTED_LANGUAGES = ['ko', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

i18n.on('languageChanged', language => {
  document.documentElement.lang = i18n.resolvedLanguage ?? language;
});

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // 뷰어의 문구는 라이브러리가 낸 묶음을 그대로 등록한다. 빠뜨리면 뷰어가 문구 키를 그대로 보인다.
    resources: {
      ko: {[DEMO_NS]: ko, [viewersI18n.ns]: viewersI18n.resources.ko},
      en: {[DEMO_NS]: en, [viewersI18n.ns]: viewersI18n.resources.en},
    },
    ns: [DEMO_NS, viewersI18n.ns],
    defaultNS: DEMO_NS,
    fallbackLng: 'en',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    // 브라우저의 `ko-KR` · `en-US` 를 `ko` · `en` 으로 읽는다.
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    interpolation: {escapeValue: false},
    // 문구가 번들 안에 있다. 첫 화면부터 번역되도록 동기로 초기화한다.
    initAsync: false,
    react: {useSuspense: false},
    detection: {order: ['localStorage', 'navigator'], caches: ['localStorage']},
  });

export {i18n};
