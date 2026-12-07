import type {ViewerPaneProps} from '@/components/types';
import VideoPlayer from '@/components/VideoPlayer';

/** 동영상 pane. */
export default function VideoPane({objectUrl}: ViewerPaneProps) {
  return <VideoPlayer src={objectUrl ?? ''} autoPlay />;
}
