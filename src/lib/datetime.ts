/**
 * 표 칸의 날짜 · 시각 표시. files.cvp.run 은 사용자가 저장한 시간대 · 형식을 따르지만(`useFormatDateTime`),
 * 이 라이브러리는 host 의 설정을 모르므로 브라우저 시간대에서 고정 형식(`YYYY-MM-DD` · `HH:mm:ss(.SSS)`)으로
 * 적는다. 데이터 표라 로케일마다 자리가 바뀌는 형식보다 정렬되는 형식이 낫다.
 */

export interface DateTimeOptions {
  /** IANA 시간대. 없으면 브라우저의 시간대다. */
  timezone?: string;
}

export interface ClockOptions extends DateTimeOptions {
  /** 초 아래 자릿수(0 · 1 · 2 · 3). */
  fractionalDigits?: 0 | 1 | 2 | 3;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function parts(ms: number, timezone: string | undefined): Record<string, string> {
  const key = timezone ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(key, formatter);
  }
  const out: Record<string, string> = {};
  for (const part of formatter.formatToParts(ms)) {
    out[part.type] = part.value;
  }
  return out;
}

/** `YYYY-MM-DD`. 잘못된 값이면 빈 글자다. */
export function formatDate(ms: number, options: DateTimeOptions = {}): string {
  if (!Number.isFinite(ms)) {
    return '';
  }
  const p = parts(ms, options.timezone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** `HH:mm:ss`(24시간). `fractionalDigits` 만큼 밀리초를 붙인다. 잘못된 값이면 빈 글자다. */
export function formatClock(ms: number, options: ClockOptions = {}): string {
  if (!Number.isFinite(ms)) {
    return '';
  }
  const p = parts(ms, options.timezone);
  const clock = `${p.hour}:${p.minute}:${p.second}`;
  const digits = options.fractionalDigits ?? 0;
  if (digits === 0) {
    return clock;
  }
  const millis = String(((Math.trunc(ms) % 1000) + 1000) % 1000).padStart(3, '0');
  return `${clock}.${millis.slice(0, digits)}`;
}
