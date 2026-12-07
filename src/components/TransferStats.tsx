import {useEffect, useState} from 'react';

import {useViewersI18n} from '@/i18n/useViewersI18n';
import type {FileSource} from '@/lib/file-source';
import {formatBytes} from '@/lib/format';

export interface TransferStatsProps {
  source?: FileSource | null;
  /** 갱신 주기(ms). 통계는 이벤트가 아니라 카운터라 주기로 읽는다. */
  intervalMs?: number;
}

/**
 * 이 파일을 보는 데 실제로 얼마나 주고받았는지.
 *
 * "필요한 만큼만 받는다" 는 이 기능의 전제인데, 눈으로 확인할 수단이 없으면
 * 어느 뷰어가 파일을 통째로 끌어오기 시작해도 아무도 모른다. 개발 빌드에서만
 * 보이므로 사용자 화면을 어지럽히지 않는다.
 */
export default function TransferStats({source, intervalMs = 500}: TransferStatsProps) {
  const {t} = useViewersI18n();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!source?.stats) {
      return;
    }
    const timer = setInterval(() => setTick(value => value + 1), intervalMs);
    return () => clearInterval(timer);
  }, [source, intervalMs]);

  if (!import.meta.env.DEV || !source?.stats) {
    return null;
  }

  // tick 은 다시 그리기 위한 것이다 — 값 자체는 카운터에서 읽는다.
  void tick;
  const {requests, fetchedBytes, hits, misses} = source.stats;

  return (
    <dl className="space-y-1 rounded-md border border-dashed p-3 text-xs">
      <div className="mb-1 font-medium text-muted-foreground">
        {t('fileBrowser.transferStats')}
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">{t('fileBrowser.transferRequests')}</dt>
        <dd className="tabular-nums">{requests}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">{t('fileBrowser.transferBytes')}</dt>
        <dd className="tabular-nums">{formatBytes(fetchedBytes)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted-foreground">{t('fileBrowser.transferCache')}</dt>
        <dd className="tabular-nums">
          {hits} / {hits + misses}
        </dd>
      </div>
    </dl>
  );
}
