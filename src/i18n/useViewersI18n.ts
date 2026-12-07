import {useTranslation} from 'react-i18next';

/** 뷰어의 i18next 네임스페이스. host 가 `viewersI18n` 으로 등록한다. */
export const I18N_NS = 'cvpViewers';

/**
 * 뷰어의 문구. 키는 files.cvp.run 의 문구 키(`fileBrowser.…` · `filePreview.…`) 그대로이고 문구는 이
 * 라이브러리의 `locales/*.json` 에 있다.
 */
export function useViewersI18n() {
  const {t, i18n} = useTranslation(I18N_NS);
  return {t, i18n};
}
