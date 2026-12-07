import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {useVirtualizer} from '@tanstack/react-virtual';
import {parquetMetadataAsync} from 'hyparquet';
import {Info, RotateCw} from 'lucide-react';

import ShimmerBlock from '@/ui/ShimmerBlock';
import {Badge} from '@/ui/badge';
import {Button} from '@/ui/button';
import {Popover, PopoverContent, PopoverTrigger} from '@/ui/popover';
import type {ViewerPaneProps} from '@/components/types';
import {useFormatDateTime} from '@/hooks/useFormatDateTime';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {errorMessage} from '@/lib/errors';
import {formatCount, formatDuration} from '@/lib/format';
import {describeParquet, type ParquetTableInfo} from '@/lib/parquet/describe';
import {formatCell, type ParquetCellFormat} from '@/lib/parquet/format';
import {ParquetPageLoader} from '@/lib/parquet/pages';
import {fileSourceBuffer} from '@/lib/parquet/source-buffer';
import {cn} from '@/ui/cn';

import PaneStatus from '@/components/panes/PaneStatus';
import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';

const ROW_HEIGHT = 32;

/** Column width by cell kind — times and 64-bit integers need more room. */
function widthOf(kind: string): string {
  return kind === 'timestamp'
    ? 'min-w-52'
    : kind === 'bigint'
      ? 'min-w-44'
      : 'min-w-36';
}
/** Pages are asked for once scrolling rests this long (roadmap D10). */
export const PARQUET_PAGE_DEBOUNCE_MS = 150;

type Loaded = {info: ParquetTableInfo; loader: ParquetPageLoader};

/**
 * Read-only Parquet table (any schema). The footer is read first to draw the
 * header; rows come in 1,000-row pages for the rows on screen, so only the row
 * groups being looked at are fetched.
 * Design: docs/plans/time-series-table-view-roadmap.md §4.5.
 */
export default function ParquetPane({source, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const {formatDate, formatClock} = useFormatDateTime();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped when a page arrives or fails, to redraw the rows.
  const [, setPageVersion] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<number>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    let loader: ParquetPageLoader | null = null;
    const file = fileSourceBuffer(source, {signal: abort.signal});
    parquetMetadataAsync(file)
      .then(metadata => {
        if (abort.signal.aborted) return;
        loader = new ParquetPageLoader({file, metadata});
        setLoaded({info: describeParquet(metadata), loader});
      })
      .catch((err: unknown) => {
        if (abort.signal.aborted) return;
        setError(errorMessage(err));
      });
    return () => {
      abort.abort();
      loader?.abort();
    };
    // Only a new file reopens it — anything else would abort the reads in flight.
  }, [source]);

  const load = useCallback(
    (index: number) => {
      const loader = loaded?.loader;
      if (!loader || loader.peek(index)) return;
      setFailed(prev => {
        if (!prev.has(index)) return prev;
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
      loader.page(index).then(
        () => setPageVersion(v => v + 1),
        (err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setFailed(prev => new Set(prev).add(index));
        }
      );
    },
    [loaded]
  );

  const rows = loaded?.info.rows ?? 0;
  // The virtualizer's values stay inside this file (no memo()'d children).
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
  });
  const items = virtualizer.getVirtualItems();
  const loader = loaded?.loader;
  const firstPage = items.length && loader ? loader.pageOf(items[0].index) : -1;
  const lastPage =
    items.length && loader ? loader.pageOf(items[items.length - 1].index) : -1;

  // The first page is read at once; later pages wait for scrolling to rest.
  const firstLoadRef = useRef(true);
  useEffect(() => {
    if (firstPage < 0) return;
    const run = () => {
      for (let p = firstPage; p <= lastPage; p++) load(p);
    };
    if (firstLoadRef.current) {
      firstLoadRef.current = false;
      run();
      return;
    }
    const timer = window.setTimeout(run, PARQUET_PAGE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [firstPage, lastPage, load]);

  const cellFormat = useMemo<ParquetCellFormat>(
    () => ({
      dateTime: ms =>
        `${formatDate(ms)} ${formatClock(ms, {fractionalDigits: ms % 1000 ? 3 : 0})}`,
      date: ms => formatDate(ms, {timezone: 'UTC'}),
      bytes: n => t('fileBrowser.parquet.bytes', {count: n}),
    }),
    [formatDate, formatClock, t]
  );

  if (error || !loaded) {
    return (
      <PaneStatus
        loading={!error}
        error={error && t('fileBrowser.parquet.readFailed', {reason: error})}
      />
    );
  }

  const {info} = loaded;
  const channels = new Map(info.cvp?.channels.map(c => [c.name, c]) ?? []);
  const minWidth = `${
    5 +
    info.columns.reduce(
      (sum, c) => sum + (c.kind === 'timestamp' ? 13 : c.kind === 'bigint' ? 11 : 9),
      0
    )
  }rem`;

  return (
    <div className="flex h-full flex-col">
      <PaneToolbarSlot slot={toolbarSlot}>
        <span className="text-xs tabular-nums text-muted-foreground">
          {t('fileBrowser.parquet.summary', {
            rows: formatCount(info.rows),
            columns: formatCount(info.columns.length),
            groups: formatCount(info.rowGroups),
          })}
        </span>
        {info.cvp && (
          <span className="text-xs text-muted-foreground">
            {t('fileBrowser.parquet.cvpSeries', {
              channels: info.cvp.channels.length,
              interval: info.cvp.interval_ms
                ? formatDuration(info.cvp.interval_ms)
                : t('fileBrowser.parquet.irregular'),
            })}
          </span>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label={t('fileBrowser.parquet.info')}
            >
              <Info className="h-3.5 w-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 space-y-2 text-xs">
            <p>
              <span className="text-muted-foreground">
                {t('fileBrowser.parquet.codecs')}
              </span>{' '}
              {info.codecs.join(', ') || '—'}
            </p>
            {info.createdBy && (
              <p className="break-words">
                <span className="text-muted-foreground">
                  {t('fileBrowser.parquet.createdBy')}
                </span>{' '}
                {info.createdBy}
              </p>
            )}
            <div>
              <p className="text-muted-foreground">
                {t('fileBrowser.parquet.metadataKeys')}
              </p>
              {info.kv.length > 0 ? (
                <ul className="mt-1 space-y-0.5 font-mono">
                  {info.kv.map(key => (
                    <li key={key} className="truncate">
                      {key}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>—</p>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </PaneToolbarSlot>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-sm" style={{minWidth}}>
          <thead className="sticky top-0 z-10 bg-background">
            <tr className="flex w-full border-b">
              <th
                scope="col"
                className="sticky left-0 w-20 shrink-0 bg-background px-3 py-1.5 text-right font-medium text-muted-foreground"
              >
                #
              </th>
              {info.columns.map(column => {
                const channel = channels.get(column.name);
                return (
                  <th
                    key={column.name}
                    scope="col"
                    className={cn(
                      'flex-1 px-3 py-1.5 font-medium',
                      column.kind === 'number' || column.kind === 'bigint'
                        ? 'text-right'
                        : 'text-left',
                      widthOf(column.kind)
                    )}
                  >
                    <span
                      className={cn(
                        'flex items-center gap-1.5',
                        (column.kind === 'number' || column.kind === 'bigint') &&
                          'justify-end'
                      )}
                    >
                      <span className="truncate">{column.name}</span>
                      {channel?.unit && (
                        <span className="font-normal text-muted-foreground">
                          ({channel.unit})
                        </span>
                      )}
                      {channel && (
                        <Badge variant="outline" className="px-1 py-0 text-[10px]">
                          {t(`fileBrowser.parquet.roles.${channel.role}`)}
                        </Badge>
                      )}
                    </span>
                    <span className="block font-mono text-[10px] font-normal text-muted-foreground">
                      {column.type}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody style={{height: virtualizer.getTotalSize(), position: 'relative'}}>
            {items.map(item => {
              const page = loader!.pageOf(item.index);
              const row = loader!.row(item.index);
              return (
                <tr
                  key={item.key}
                  data-row={item.index}
                  className="absolute left-0 flex w-full items-center border-b bg-background"
                  style={{top: item.start, height: item.size}}
                >
                  <td className="sticky left-0 w-20 shrink-0 bg-inherit px-3 text-right tabular-nums text-muted-foreground">
                    {item.index + 1}
                  </td>
                  {failed.has(page) ? (
                    <td className="flex flex-1 items-center gap-2 px-3 text-xs text-destructive">
                      {t('fileBrowser.parquet.pageFailed')}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 gap-1 px-2 text-xs"
                        onClick={() => load(page)}
                      >
                        <RotateCw className="h-3 w-3" />
                        {t('fileBrowser.parquet.retry')}
                      </Button>
                    </td>
                  ) : (
                    info.columns.map(column => {
                      if (!row) {
                        return (
                          <td
                            key={column.name}
                            className={cn('flex-1 px-3', widthOf(column.kind))}
                          >
                            <ShimmerBlock className="h-3 w-16" />
                          </td>
                        );
                      }
                      const text = formatCell(
                        row[column.name],
                        column.kind,
                        cellFormat
                      );
                      const numeric =
                        column.kind === 'number' || column.kind === 'bigint';
                      return (
                        <td
                          key={column.name}
                          className={cn(
                            'flex-1 truncate px-3',
                            widthOf(column.kind),
                            numeric && 'text-right tabular-nums',
                            (column.kind === 'nested' || column.kind === 'bytes') &&
                              'font-mono text-xs',
                            text === '—' && 'text-muted-foreground'
                          )}
                        >
                          {column.kind === 'timestamp' && text !== '—' ? (
                            <time
                              dateTime={new Date(
                                Number(row[column.name])
                              ).toISOString()}
                            >
                              {text}
                            </time>
                          ) : (
                            text
                          )}
                        </td>
                      );
                    })
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
