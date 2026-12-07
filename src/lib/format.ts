/**
 * 표시용 수 · 크기 · 길이. files.cvp.run 의 `lib/format.ts` 에서 뷰어가 쓰는 함수만 옮겼다.
 */

/**
 * 길이를 가장 큰 두 단위로 적는다("2h 14m"). 1초 미만은 ms 로 적는다.
 */
export function formatDuration(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    return '—';
  }
  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)}ms`;
  }
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  // 단위 표 밖으로 나가지 않게 묶는다 — 1 미만은 B, 표보다 크면 가장 큰 단위.
  const i = Math.min(
    Math.max(Math.floor(Math.log(bytes) / Math.log(k)), 0),
    sizes.length - 1
  );
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * 큰 수를 로케일에 맞춰 축약한다 — ko 는 "1.2만", en 은 "1.2K".
 * 1000 미만은 축약해도 짧아지지 않으므로 그대로 둔다.
 */
export function formatCount(value: number, locale?: string): string {
  const n = Math.max(0, Math.trunc(value));
  if (n < 1000) {
    return String(n);
  }
  try {
    return new Intl.NumberFormat(locale, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(n);
  } catch {
    // 알 수 없는 로케일 태그 — 축약 없이라도 읽히는 편이 낫다.
    return String(n);
  }
}
