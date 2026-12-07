import {describe, expect, it} from 'vitest';

import {formatCell, PARQUET_NESTED_MAX} from '@/lib/parquet/format';

const fmt = {
  dateTime: (ms: number) => `dt${ms}`,
  date: (ms: number) => `d${ms}`,
  bytes: (n: number) => `<${n} bytes>`,
};

describe('formatCell', () => {
  it('keeps bigint precision', () => {
    expect(formatCell(2n ** 53n + 1n, 'bigint', fmt)).toBe('9007199254740993');
  });

  it('shows integers exactly and fractions with four digits', () => {
    expect(formatCell(123456, 'number', fmt)).toBe('123456');
    expect(formatCell(1 / 3, 'number', fmt)).toBe('0.3333');
    expect(formatCell(NaN, 'number', fmt)).toBe('—');
  });

  it('formats timestamps and dates with the given formatters', () => {
    expect(formatCell(1000, 'timestamp', fmt)).toBe('dt1000');
    expect(formatCell(new Date(2000), 'timestamp', fmt)).toBe('dt2000');
    expect(formatCell(86_400_000, 'date', fmt)).toBe('d86400000');
  });

  it('shows nulls, booleans and bytes', () => {
    expect(formatCell(null, 'string', fmt)).toBe('—');
    expect(formatCell(undefined, 'number', fmt)).toBe('—');
    expect(formatCell(false, 'boolean', fmt)).toBe('false');
    expect(formatCell(new Uint8Array(3), 'bytes', fmt)).toBe('<3 bytes>');
  });

  it('prints nested values as one cut JSON line', () => {
    expect(formatCell({a: 1n, b: [1, 'x']}, 'nested', fmt)).toBe(
      '{"a":"1","b":[1,"x"]}'
    );
    const long = formatCell(['z'.repeat(300)], 'nested', fmt);
    expect(long).toHaveLength(PARQUET_NESTED_MAX + 1);
    expect(long.endsWith('…')).toBe(true);
  });
});
