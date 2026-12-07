import {FilePlus, FolderPlus, Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CvpLogo from '~/chrome/CvpLogo';
import {
  GitHubIcon,
  ICON_LINK_CLASS,
  LanguageSwitcher,
  ThemeSwitcher,
} from '~/chrome/Switchers';
import {Button} from '~/ui/button';

export const REPOSITORY_URL = 'https://github.com/cvprun/cvp-viewers';
export const HOME_URL = 'https://www.cvp.run';

export interface TopBarProps {
  /** 놓은 파일이 있는가(모두 지우기를 보인다). */
  hasFiles: boolean;
  onAddFiles: () => void;
  onAddFolder: () => void;
  onClearAll: () => void;
}

/** 위 띠: CVP 로고(홈페이지) · 앱 이름 · 파일 추가 · 폴더 추가 · 모두 지우기 · 언어 · 테마 · 저장소. */
export default function TopBar({
  hasFiles,
  onAddFiles,
  onAddFolder,
  onClearAll,
}: TopBarProps) {
  const {t} = useTranslation();
  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <a
        href={HOME_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={t('app.home')}
        className="rounded-sm text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CvpLogo className="h-6 w-auto" />
      </a>
      <h1 className="mr-2 text-sm font-semibold">{t('app.title')}</h1>
      <Button variant="outline" size="sm" onClick={onAddFiles}>
        <FilePlus />
        {t('topbar.addFiles')}
      </Button>
      <Button variant="outline" size="sm" onClick={onAddFolder}>
        <FolderPlus />
        {t('topbar.addFolder')}
      </Button>
      {hasFiles && (
        <Button variant="ghost" size="sm" onClick={onClearAll}>
          <Trash2 />
          {t('topbar.clearAll')}
        </Button>
      )}
      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitcher />
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('app.repository')}
          className={ICON_LINK_CLASS}
        >
          <GitHubIcon className="size-4" />
        </a>
      </div>
    </header>
  );
}
