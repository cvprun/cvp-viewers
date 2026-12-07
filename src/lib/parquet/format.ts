/**
 * One Parquet cell → display text (roadmap D9, D11). Large integers keep full
 * precision (bigint → string), timestamps and dates go through the user's
 * time format, nested values print as one JSON line cut at 120 characters.
 */
import type {ParquetCellKind} from '@/lib/parquet/describe';

/**
 * 숫자 한 칸. 유효 숫자 4자리, [1e-3, 1e5) 밖은 지수 표기, 없는 값은 줄표다. app.cvp.run 의
 * `lib/timeseries/format.ts` 의 `formatValue` 를 옮겼다.
 */
export function formatValue(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return v.toExponential(2);
  return Number(v.toPrecision(4)).toString();
}

/** Nested values longer than this are cut with an ellipsis. */
export const PARQUET_NESTED_MAX = 120;

export interface ParquetCellFormat {
  dateTime: (ms: number) => string;
  date: (ms: number) => string;
  /** Text for a byte array that is not a string. */
  bytes: (length: number) => string;
}

function json(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v === 'bigint') return v.toString();
    if (v instanceof Uint8Array) return `<${v.byteLength} bytes>`;
    return v;
  });
}

export function formatCell(
  value: unknown,
  kind: ParquetCellKind,
  fmt: ParquetCellFormat
): string {
  if (value === null || value === undefined) return '—';
  if (value instanceof Uint8Array) return fmt.bytes(value.byteLength);
  switch (kind) {
    case 'timestamp':
    case 'date': {
      const ms = value instanceof Date ? value.getTime() : Number(value);
      if (!Number.isFinite(ms)) return '—';
      return kind === 'date' ? fmt.date(ms) : fmt.dateTime(ms);
    }
    case 'nested': {
      const text = typeof value === 'string' ? value : (json(value) ?? '');
      return text.length > PARQUET_NESTED_MAX
        ? `${text.slice(0, PARQUET_NESTED_MAX)}…`
        : text;
    }
  }
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') {
    // NaN is how CVP series store a missing value.
    if (!Number.isFinite(value)) return formatValue(value);
    return Number.isInteger(value) ? String(value) : formatValue(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return value;
  return json(value) ?? String(value);
}
