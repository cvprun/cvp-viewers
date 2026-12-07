import ImageViewer from '@/components/ImageViewer';
import type {ViewerPaneProps} from '@/components/types';

/**
 * 이미지 pane. 셸이 풀어 준 주소를 그대로 `<img>` 에 물린다.
 *
 * direct(presigned) 모드에서는 바이트가 JS 를 거치지 않아 브라우저의 디코딩·
 * 캐시가 그대로 살아난다.
 */
export default function ImagePane({
  objectUrl,
  ctx,
  arrowInterceptRef,
}: ViewerPaneProps) {
  return (
    <ImageViewer
      src={objectUrl ?? ''}
      alt={ctx.name}
      arrowInterceptRef={arrowInterceptRef}
    />
  );
}
