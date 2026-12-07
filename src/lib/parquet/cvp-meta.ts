/**
 * CVP 가 정규화한 시계열 Parquet 의 자기 설명 메타(`cvp.ts` 키). app.cvp.run 의 `constants/timeseries.ts` ·
 * `types/timeseries.ts` 에서 Parquet 뷰어가 읽는 부분만 옮겼다(시계열 기능은 이 앱에 없다). 다른 앱이 만든
 * 파일을 올렸을 때 열 역할 · 단위를 보여 주는 데만 쓴다.
 */

/** 파일 key-value 메타에서 시계열 메타가 실린 키. */
export const TS_PARQUET_META_KEY = 'cvp.ts';

export type ChannelRole = 'target' | 'covariate_past' | 'covariate_known';
export type ChannelDtype = 'f64' | 'i64' | 'str' | 'bool';

export interface TimeSeriesChannel {
  name: string;
  role: ChannelRole;
  dtype: ChannelDtype;
  unit?: string;
  min?: number;
  max?: number;
  nulls?: number;
  values?: string[];
}

/** 시계열 한 개의 메타. 뷰어는 `channels` · `interval_ms` · `rows` 만 읽는다. */
export interface TimeSeriesSampleMeta {
  version: 1;
  series_id: string;
  timezone: string;
  start_ms: number;
  end_ms: number;
  rows: number;
  interval_ms: number | null;
  regular: boolean;
  channels: TimeSeriesChannel[];
  static?: Record<string, string | number | boolean>;
}
