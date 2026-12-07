import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key} ${JSON.stringify(opts)}` : key,
  }),
}));
vi.mock('@/hooks/useFormatDateTime', () => ({
  useFormatDateTime: () => ({
    formatDate: (ms: number) => `D${ms}`,
    formatClock: (ms: number) => `C${ms}`,
  }),
}));

import {makeFakeSource} from '@/test/fake-source';
import {stubVirtualLayout} from '@/test/virtual-layout';
import ParquetPane, {PARQUET_PAGE_DEBOUNCE_MS} from '@/components/panes/ParquetPane';
import type {ToolbarSlot} from '@/components/types';
import {
  mixedParquet,
  numbersParquet,
  RealmTextEncoder,
} from '@/lib/parquet/__tests__/fixtures';
import {writeSeriesParquet} from '@/lib/parquet/__tests__/write-series';
import {fileTypeContext} from '@/lib/viewers/registry';

vi.stubGlobal('TextEncoder', RealmTextEncoder);

let toolbar: HTMLElement;
function slot(): ToolbarSlot {
  return {container: toolbar, setPresent: () => {}};
}

function renderPane(buf: ArrayBuffer, name = 'data.parquet') {
  const source = makeFakeSource({name, bytes: new Uint8Array(buf)});
  render(
    <ParquetPane source={source} ctx={fileTypeContext(name, '')} toolbarSlot={slot()} />
  );
  return source;
}

beforeEach(() => {
  stubVirtualLayout();
  toolbar = document.createElement('div');
  document.body.appendChild(toolbar);
});

afterEach(() => {
  toolbar.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ParquetPane', () => {
  it('shows headers with type notes and the first page', async () => {
    renderPane(mixedParquet());
    expect(await screen.findByRole('columnheader', {name: /^big/})).toHaveTextContent(
      'int64'
    );
    expect(screen.getByRole('columnheader', {name: /^at_us/})).toHaveTextContent(
      'timestamp[us]'
    );
    expect(await screen.findByText('9007199254740993')).toBeInTheDocument();
    const first = document.querySelector('tr[data-row="0"]')!;
    expect(first.textContent).toContain('fileBrowser.parquet.bytes {"count":3}');
    expect(first.querySelector('time')?.getAttribute('dateTime')).toBe(
      '2026-09-24T03:04:05.000Z'
    );
    expect(first.textContent).toContain('["x","y"]');
    expect(toolbar.textContent).toContain('fileBrowser.parquet.summary');
  });

  it('asks for the next page once scrolling rests', async () => {
    const buf = numbersParquet(5000, 500);
    renderPane(buf);
    await screen.findByText('0.5');
    const scroller = document.querySelector('.overflow-auto') as HTMLElement;
    vi.useFakeTimers({shouldAdvanceTime: true});
    act(() => {
      Object.defineProperty(scroller, 'scrollTop', {
        value: 32 * 3000,
        configurable: true,
      });
      fireEvent.scroll(scroller);
    });
    // Skeleton until the debounce fires and the page arrives.
    expect(
      document.querySelector('tr[data-row="3000"] [data-slot="shimmer"]')
    ).not.toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PARQUET_PAGE_DEBOUNCE_MS + 10);
    });
    await waitFor(() =>
      expect(document.querySelector('tr[data-row="3000"]')?.textContent).toContain(
        '1500'
      )
    );
  });

  it('offers a retry for a page that failed', async () => {
    const buf = numbersParquet(10);
    const source = makeFakeSource({name: 'x.parquet', bytes: new Uint8Array(buf)});
    const read = source.read.bind(source);
    let failures = 1;
    // The footer read (from offset 0 for a file this small) succeeds; the
    // first column chunk read fails once.
    source.read = async (range, signal) => {
      if (range.offset > 0 && failures > 0) {
        failures -= 1;
        throw new Error('offline');
      }
      return read(range, signal);
    };
    render(<ParquetPane source={source} ctx={fileTypeContext('x.parquet', '')} />);
    fireEvent.click(
      await screen
        .findAllByRole('button', {name: /fileBrowser.parquet.retry/})
        .then(b => b[0])
    );
    expect(await screen.findByText('0.5')).toBeInTheDocument();
  });

  it('summarizes a CVP series and badges its channels', async () => {
    const buf = writeSeriesParquet({
      columns: {
        ts: Float64Array.from([0, 60_000]),
        channels: {temp: Float64Array.from([1, NaN])},
      },
      meta: {
        version: 1,
        series_id: 's',
        timezone: 'UTC',
        start_ms: 0,
        end_ms: 60_000,
        rows: 2,
        interval_ms: 60_000,
        regular: true,
        channels: [{name: 'temp', role: 'target', dtype: 'f64', unit: '°C'}],
      },
    });
    renderPane(buf);
    const header = await screen.findByRole('columnheader', {name: /^temp/});
    expect(header).toHaveTextContent('(°C)');
    expect(header).toHaveTextContent('fileBrowser.parquet.roles.target');
    expect(toolbar.textContent).toContain('fileBrowser.parquet.cvpSeries');
    await waitFor(() =>
      expect(document.querySelector('tr[data-row="1"]')?.textContent).toContain('—')
    );
  });

  it('reports a file that is not Parquet', async () => {
    renderPane(
      new TextEncoder().encode('not a parquet file at all').buffer as ArrayBuffer
    );
    expect(
      await screen.findByText(/fileBrowser.parquet.readFailed/)
    ).toBeInTheDocument();
  });
});
