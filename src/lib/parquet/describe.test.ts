import {parquetMetadata} from 'hyparquet';
import {describe, expect, it, vi} from 'vitest';

import {writeSeriesParquet} from '@/lib/parquet/__tests__/write-series';

import {
  mixedParquet,
  numbersParquet,
  RealmTextEncoder,
} from '@/lib/parquet/__tests__/fixtures';
import {describeParquet} from '@/lib/parquet/describe';

vi.stubGlobal('TextEncoder', RealmTextEncoder);

describe('describeParquet', () => {
  it('tells the column kinds apart', () => {
    const info = describeParquet(parquetMetadata(mixedParquet()));
    expect(info.columns).toEqual([
      {name: 'big', kind: 'bigint', type: 'int64'},
      {name: 'f', kind: 'number', type: 'double'},
      {name: 's', kind: 'string', type: 'string'},
      {name: 'ok', kind: 'boolean', type: 'bool'},
      {name: 'at_ms', kind: 'timestamp', type: 'timestamp[ms]'},
      {name: 'at_us', kind: 'timestamp', type: 'timestamp[us]'},
      {name: 'day', kind: 'date', type: 'date'},
      {name: 'raw', kind: 'bytes', type: 'bytes'},
      {name: 'tags', kind: 'nested', type: 'list'},
    ]);
    expect(info.rows).toBe(3);
    expect(info.cvp).toBeUndefined();
  });

  it('counts row groups and codecs', () => {
    const info = describeParquet(parquetMetadata(numbersParquet(1001, 250)));
    expect(info.rows).toBe(1001);
    expect(info.rowGroups).toBe(5);
    expect(info.codecs).toEqual(['SNAPPY']);
  });

  it('reads the CVP series metadata', () => {
    const meta = {
      version: 1 as const,
      series_id: 'press-01',
      timezone: 'UTC',
      start_ms: 0,
      end_ms: 1000,
      rows: 2,
      interval_ms: 1000,
      regular: true,
      channels: [
        {name: 'temp', role: 'target' as const, dtype: 'f64' as const, unit: '°C'},
      ],
    };
    const buf = writeSeriesParquet({
      columns: {
        ts: Float64Array.from([0, 1000]),
        channels: {temp: Float64Array.from([1, 2])},
      },
      meta,
    });
    const info = describeParquet(parquetMetadata(buf));
    expect(info.cvp).toEqual(meta);
    expect(info.kv).toEqual(['cvp.ts']);
    expect(info.columns[0]).toEqual({
      name: 'ts',
      kind: 'timestamp',
      type: 'timestamp[ms]',
    });
  });
});
