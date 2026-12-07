import {parquetWriteBuffer} from 'hyparquet-writer';

import ParquetPane from '@/components/panes/ParquetPane';
import {createMemorySource} from '@/lib/file-source/memory-source';
import {mixedParquet, numbersParquet} from '@/lib/parquet/__tests__/fixtures';
import {writeSeriesParquet} from '@/lib/parquet/__tests__/write-series';
import {fileTypeContext} from '@/lib/viewers/registry';

import type {Meta, StoryObj} from '@storybook/react-vite';

// 만든 Parquet 바이트를 메모리 소스로 그대로 넘긴다.
function source(name: string, buf: ArrayBuffer) {
  return {
    source: createMemorySource(new Uint8Array(buf), {id: `story/${name}`, name}),
    ctx: fileTypeContext(name, ''),
  };
}

const meta = {
  title: 'components/panes/ParquetPane',
  component: ParquetPane,
  decorators: [
    Story => (
      <div style={{height: '70vh', width: '100%'}}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ParquetPane>;

export default meta;
type Story = StoryObj<typeof meta>;

const N = 10_080;
const t0 = Date.UTC(2026, 8, 3);
const series = writeSeriesParquet({
  columns: {
    ts: Float64Array.from({length: N}, (_, i) => t0 + i * 60_000),
    channels: {
      temp_c: Float64Array.from({length: N}, (_, i) =>
        i % 97 === 0 ? NaN : 62 + 6 * Math.sin(i / 229)
      ),
      vibration_rms: Float64Array.from(
        {length: N},
        (_, i) => 2 + 0.4 * Math.sin(i / 40)
      ),
      state: Array.from({length: N}, (_, i) =>
        Math.sin(i / 229) > -0.2 ? 'run' : 'idle'
      ),
    },
  },
  meta: {
    version: 1,
    series_id: 'press-01',
    timezone: 'Asia/Seoul',
    start_ms: t0,
    end_ms: t0 + (N - 1) * 60_000,
    rows: N,
    interval_ms: 60_000,
    regular: true,
    channels: [
      {name: 'temp_c', role: 'target', dtype: 'f64', unit: '°C'},
      {name: 'vibration_rms', role: 'covariate_past', dtype: 'f64', unit: 'mm/s'},
      {name: 'state', role: 'covariate_known', dtype: 'str'},
    ],
  },
});

export const CvpSeries: Story = {args: source('press-01.parquet', series)};

export const MixedTypes: Story = {args: source('mixed.parquet', mixedParquet())};

export const ManyRows: Story = {
  args: source('numbers.parquet', numbersParquet(200_000, 50_000)),
};

export const SixtyColumns: Story = {
  args: source(
    'wide.parquet',
    parquetWriteBuffer({
      columnData: Array.from({length: 60}, (_, c) => ({
        name: `feature_${String(c).padStart(2, '0')}`,
        data: Float64Array.from({length: 500}, (_, i) => Math.sin(i / (c + 1)) * 100),
        type: 'DOUBLE' as const,
        nullable: false,
      })),
    })
  ),
};

export const BrokenFile: Story = {
  args: source(
    'broken.parquet',
    new TextEncoder().encode('PAR1 not really').buffer as ArrayBuffer
  ),
};
