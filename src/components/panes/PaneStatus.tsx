import {Loader2} from 'lucide-react';

import {useViewersI18n} from '@/i18n/useViewersI18n';

interface PaneStatusProps {
  loading?: boolean;
  error?: string | null;
}

/**
 * pane 이 스스로 읽는 동안(또는 실패했을 때) 채우는 자리. 읽는 중도 실패도 아니면
 * 빈 자리로 둔다 — 받는 중이 아닌데 "다운로드 중" 을 보이지 않는다(`loading` 일 때만).
 */
export default function PaneStatus({loading = false, error = null}: PaneStatusProps) {
  const {t} = useViewersI18n();

  return (
    <div className="flex h-full items-center justify-center p-8">
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : loading ? (
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {t('filePreview.downloading')}
          </p>
        </div>
      ) : null}
    </div>
  );
}
