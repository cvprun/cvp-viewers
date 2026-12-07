import {useEffect, useMemo, useRef, useState} from 'react';

import {useVirtualizer} from '@tanstack/react-virtual';

import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {errorMessage, isAbortError} from '@/lib/errors';

/** 한 줄에 그리는 바이트 수. */
const BYTES_PER_ROW = 16;
/** 한 줄 높이(px). 가상 스크롤 계산의 기준이다. */
const ROW_HEIGHT = 20;
/** 화면 위아래로 미리 읽어 두는 줄 수. */
const OVERSCAN_ROWS = 64;

function hex(value: number, width = 2): string {
  return value.toString(16).toUpperCase().padStart(width, '0');
}

/** 인쇄 가능한 ASCII 만 그대로, 나머지는 점. */
function printable(byte: number): string {
  return byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : '.';
}

/**
 * 헥스 뷰어 — 모든 파일의 마지막 폴백.
 *
 * 보이는 줄에 해당하는 구간만 읽으므로 파일 크기와 무관하다. 이 뷰어가 있기
 * 때문에 "미리보기를 지원하지 않습니다" 라는 막다른 화면이 사라진다.
 */
export default function HexPane({source}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  // 전역 `window` 를 가리지 않도록 이름을 달리한다.
  const [chunk, setChunk] = useState<{offset: number; bytes: Uint8Array} | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rowCount = Math.max(1, Math.ceil(source.size / BYTES_PER_ROW));
  const offsetWidth = Math.max(8, hex(Math.max(0, source.size - 1)).length);

  // 아래 훅 때문에 컴파일러가 이 컴포넌트의 메모이제이션을 건너뛴다. 여기서는
  // 문제가 되지 않는다 — 가상화기가 돌려주는 값은 전부 이 파일 안에서만 쓰이고,
  // memo() 된 자식으로 넘어가지 않는다.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN_ROWS,
  });

  const rows = virtualizer.getVirtualItems();
  const firstRow = rows[0]?.index ?? 0;
  const lastRow = rows[rows.length - 1]?.index ?? 0;

  // 보이는 줄 범위가 바뀔 때만 읽는다. 소스의 청크 리더가 정렬·병합·캐시를
  // 맡으므로 여기서는 필요한 구간을 그대로 요구하면 된다.
  useEffect(() => {
    if (source.size === 0) {
      return;
    }
    const offset = firstRow * BYTES_PER_ROW;
    const length = Math.min(
      (lastRow - firstRow + 1) * BYTES_PER_ROW,
      source.size - offset
    );
    if (length <= 0) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    source
      .read({offset, length}, controller.signal)
      .then(bytes => {
        if (!cancelled) {
          setChunk({offset, bytes});
        }
      })
      .catch((e: unknown) => {
        if (!cancelled && !controller.signal.aborted && !isAbortError(e)) {
          setError(errorMessage(e));
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [source, firstRow, lastRow]);

  const byteAt = useMemo(() => {
    return (absolute: number): number | null => {
      if (!chunk) {
        return null;
      }
      const index = absolute - chunk.offset;
      return index >= 0 && index < chunk.bytes.byteLength ? chunk.bytes[index] : null;
    };
  }, [chunk]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    );
  }

  if (source.size === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <p className="text-sm text-muted-foreground">{t('fileBrowser.emptyFile')}</p>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-auto bg-background font-mono text-xs"
    >
      <div style={{height: virtualizer.getTotalSize(), position: 'relative'}}>
        {rows.map(row => {
          const base = row.index * BYTES_PER_ROW;
          const cells: (number | null)[] = [];
          for (let i = 0; i < BYTES_PER_ROW; i += 1) {
            cells.push(base + i < source.size ? byteAt(base + i) : null);
          }
          return (
            <div
              key={row.key}
              className="absolute left-0 flex w-full items-center gap-4 whitespace-pre px-4 leading-5"
              style={{top: row.start, height: row.size}}
            >
              <span className="select-none text-muted-foreground">
                {hex(base, offsetWidth)}
              </span>
              <span className="tabular-nums">
                {cells.map(byte => (byte === null ? '  ' : hex(byte))).join(' ')}
              </span>
              <span className="text-muted-foreground">
                {cells.map(byte => (byte === null ? ' ' : printable(byte))).join('')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
