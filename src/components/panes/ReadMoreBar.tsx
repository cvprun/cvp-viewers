import {Button} from '@/ui/button';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {formatBytes} from '@/lib/format';

export interface ReadMoreBarProps {
  loadedBytes: number;
  totalBytes: number;
  truncated: boolean;
  onReadMore?: () => void;
  onReadAll?: () => void;
  /** 이 크기를 넘으면 "전부 읽기" 를 감춘다(메인 스레드 보호). */
  readAllLimit?: number;
}

/**
 * "여기까지 읽었다" 표시와 더 읽기 버튼.
 *
 * 부분 읽기 뷰어는 조용히 잘라 두면 사용자가 파일이 짧다고 믿는다 — 얼마나
 * 읽었는지와 더 읽는 방법을 같은 자리에 둔다.
 */
export default function ReadMoreBar({
  loadedBytes,
  totalBytes,
  truncated,
  onReadMore,
  onReadAll,
  readAllLimit,
}: ReadMoreBarProps) {
  const {t} = useViewersI18n();
  if (!truncated) {
    return null;
  }
  const canReadAll =
    !!onReadAll && (readAllLimit === undefined || totalBytes <= readAllLimit);

  return (
    <div className="flex flex-shrink-0 items-center justify-center gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
      <span>
        {t('fileBrowser.loadedOf', {
          loaded: formatBytes(loadedBytes),
          total: formatBytes(totalBytes),
        })}
      </span>
      {onReadMore && (
        <Button variant="outline" size="sm" onClick={onReadMore}>
          {t('fileBrowser.readMore')}
        </Button>
      )}
      {canReadAll && (
        <Button variant="ghost" size="sm" onClick={onReadAll}>
          {t('fileBrowser.readAll')}
        </Button>
      )}
    </div>
  );
}
