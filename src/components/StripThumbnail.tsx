import {useEffect, useState} from 'react';
import type {ReactNode} from 'react';

import type {FileSource} from '@/lib/file-source';

export interface StripThumbnailProps {
  source: FileSource;
  /** 썸네일을 못 그릴 때 대신 그릴 것(보통 파일 아이콘). */
  fallback?: ReactNode;
}

/**
 * 스트립 한 칸의 썸네일.
 *
 * 이미지이면서 바이트를 받지 않고 주소를 얻을 수 있을 때만 그림을 그린다.
 * 그 밖에는 fallback(아이콘)이다 — 목록을 여는 것만으로 파일을 내려받는 일이
 * 없어야 한다.
 */
export default function StripThumbnail({source, fallback}: StripThumbnailProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!source.declaredMime.startsWith('image/')) {
      return;
    }
    let cancelled = false;
    source
      .previewUrl()
      .then(resolved => {
        if (!cancelled) {
          setUrl(resolved);
        }
      })
      .catch(() => {
        // 주소를 못 얻으면 아이콘으로 둔다.
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  if (!url) {
    return <>{fallback}</>;
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      className="h-6 w-6 shrink-0 rounded object-cover"
    />
  );
}
