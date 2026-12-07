/**
 * 시험용 시계열 Parquet 쓰기. app.cvp.run 의 `lib/timeseries/parquet.ts` 의 `writeSeriesParquet` 를 옮겼다.
 * `ts` 를 맨 앞(INT64 TIMESTAMP_MILLIS)에, 채널을 메타 순서대로 두고 메타를 `cvp.ts` 에 싣는다.
 */
import {parquetWriteBuffer} from 'hyparquet-writer';

import {TS_PARQUET_META_KEY, type TimeSeriesSampleMeta} from '@/lib/parquet/cvp-meta';

export interface SeriesPayload {
  columns: {
    ts: Float64Array;
    channels: Record<string, Float64Array | (string | null)[]>;
  };
  meta: TimeSeriesSampleMeta;
}

const TS_ROW_GROUP_SIZE = 65_536;

export function writeSeriesParquet(series: SeriesPayload): ArrayBuffer {
  const {columns, meta} = series;
  const ts = new BigInt64Array(columns.ts.length);
  for (let i = 0; i < ts.length; i++) ts[i] = BigInt(Math.round(columns.ts[i]));
  const columnData: Array<{
    name: string;
    data: ArrayLike<unknown>;
    type: 'TIMESTAMP' | 'DOUBLE' | 'STRING';
    nullable: boolean;
  }> = [{name: 'ts', data: ts, type: 'TIMESTAMP', nullable: false}];
  for (const channel of meta.channels) {
    const data = columns.channels[channel.name] ?? [];
    if (channel.dtype === 'str') {
      columnData.push({
        name: channel.name,
        data: Array.from(data as ArrayLike<unknown>),
        type: 'STRING',
        nullable: true,
      });
    } else {
      columnData.push({name: channel.name, data, type: 'DOUBLE', nullable: false});
    }
  }
  return parquetWriteBuffer({
    columnData: columnData as never,
    rowGroupSize: TS_ROW_GROUP_SIZE,
    kvMetadata: [{key: TS_PARQUET_META_KEY, value: JSON.stringify(meta)}],
  });
}
