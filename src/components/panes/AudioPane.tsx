import type {ViewerPaneProps} from '@/components/types';

/** 오디오 pane. 브라우저 기본 컨트롤을 그대로 쓴다. */
export default function AudioPane({objectUrl, ctx}: ViewerPaneProps) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <audio
        src={objectUrl ?? ''}
        controls
        className="w-full max-w-md"
        aria-label={ctx.name}
      />
    </div>
  );
}
