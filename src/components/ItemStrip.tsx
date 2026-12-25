import {useEffect, useRef} from 'react';

import FileIcon from '@/components/FileIcon';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import type {FileSource} from '@/lib/file-source';
import {cn} from '@/ui/cn';

import StripThumbnail from '@/components/StripThumbnail';

export interface ItemStripProps {
  items: readonly FileSource[];
  index?: number;
  onSelect?: (index: number) => void;
  className?: string;
}

/**
 * 현재 폴더의 항목 목록 — 팝업 안에서 "여기가 어디쯤인지" 보여 주는 자리.
 *
 * 이미지 썸네일은 **직행 주소가 있을 때만** 그린다. 프록시 경로에서는 미리보기
 * 주소를 만드는 데 파일을 통째로 받아야 해서, 스무 개를 늘어놓는 것만으로
 * 수백 MB 를 끌어오게 된다 — 그런 자리에는 아이콘을 둔다.
 */
export default function ItemStrip({
  items,
  index = -1,
  onSelect,
  className,
}: ItemStripProps) {
  const {t} = useViewersI18n();
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({block: 'nearest'});
  }, [index]);

  return (
    <ul
      className={cn('h-full space-y-1 overflow-y-auto p-2', className)}
      aria-label={t('fileBrowser.items')}
    >
      {items.map((source, i) => (
        <li key={source.id}>
          <button
            ref={i === index ? activeRef : undefined}
            type="button"
            onClick={() => onSelect?.(i)}
            aria-current={i === index}
            className={cn(
              'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors',
              i === index
                ? 'bg-primary/15 text-foreground ring-1 ring-primary/50'
                : 'text-muted-foreground hover:bg-muted/60'
            )}
          >
            <StripThumbnail
              source={source}
              fallback={
                <FileIcon
                  name={source.name}
                  type={source.declaredMime}
                  className="h-6 w-6 shrink-0"
                />
              }
            />
            <span className="truncate">{source.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
