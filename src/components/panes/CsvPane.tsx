import {useMemo, useRef} from 'react';

import {useVirtualizer} from '@tanstack/react-virtual';

import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {useSourceText} from '@/hooks/useSourceText';
import {detectDelimiter, parseCsv} from '@/lib/file-preview';

import PaneStatus from '@/components/panes/PaneStatus';
import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';
import ReadMoreBar from '@/components/panes/ReadMoreBar';

/** 처음에 읽는 양. */
export const CSV_INITIAL_BYTES = 4 * 1024 * 1024;
/** 표로 그릴 수 있는 상한. */
export const CSV_MAX_BYTES = 64 * 1024 * 1024;
const ROW_HEIGHT = 34;

/** CSV/TSV 뷰어. 행 수 상한 없이 가상 스크롤로 그린다. */
export default function CsvPane({source, ctx, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const scrollRef = useRef<HTMLDivElement>(null);

  const {text, truncated, loading, error, loadedBytes, readMore, readAll} =
    useSourceText(source, {initialBytes: CSV_INITIAL_BYTES, maxBytes: CSV_MAX_BYTES});

  const {header, body} = useMemo(() => {
    const firstLine = text.slice(0, text.indexOf('\n') + 1 || text.length);
    const rows = parseCsv(text, detectDelimiter(firstLine, ctx.ext));
    // 마지막 줄은 읽기 창 경계에서 잘렸을 수 있다 — 더 읽을 것이 남았으면 버린다.
    const usable = truncated && rows.length > 1 ? rows.slice(0, -1) : rows;
    const [first, ...rest] = usable;
    return {header: first ?? [], body: rest};
  }, [text, ctx.ext, truncated]);

  // 아래 훅 때문에 컴파일러가 이 컴포넌트의 메모이제이션을 건너뛴다. 여기서는
  // 문제가 되지 않는다 — 가상화기가 돌려주는 값은 전부 이 파일 안에서만 쓰이고,
  // memo() 된 자식으로 넘어가지 않는다.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: body.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
  });

  if (loading || error) {
    return <PaneStatus loading={loading} error={error} />;
  }

  if (header.length === 0) {
    return (
      <pre className="h-full overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-sm">
        {text}
      </pre>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <PaneToolbarSlot slot={toolbarSlot}>
        <span className="text-xs tabular-nums text-muted-foreground">
          {t('fileBrowser.rows', {count: body.length})}
        </span>
      </PaneToolbarSlot>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-background">
            <tr>
              {header.map((cell, i) => (
                <th
                  key={i}
                  scope="col"
                  className="whitespace-nowrap border-b px-3 py-2 text-left font-medium"
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody style={{height: virtualizer.getTotalSize(), position: 'relative'}}>
            {virtualizer.getVirtualItems().map(row => (
              <tr
                key={row.key}
                className="absolute left-0 flex w-full items-center border-b"
                style={{top: row.start, height: row.size}}
              >
                {header.map((_, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="flex-1 truncate whitespace-nowrap px-3 py-2"
                  >
                    {body[row.index]?.[cellIndex] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ReadMoreBar
        loadedBytes={loadedBytes}
        totalBytes={source.size}
        truncated={truncated}
        onReadMore={readMore}
        onReadAll={readAll}
        readAllLimit={CSV_MAX_BYTES}
      />
    </div>
  );
}
