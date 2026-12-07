import {useEffect, useState} from 'react';

import {filesFromDataTransfer, hasFiles, type DroppedFile} from '~/chrome/files';

/**
 * 창 어디에 놓아도 파일을 받는다. 파일을 끌고 있는 동안 `dragging` 이 참이다. 대화상자 위에 놓은 것도 받는다.
 */
export function useFileDrop(onFiles: (files: DroppedFile[]) => void): {
  dragging: boolean;
} {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    let depth = 0;
    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      depth++;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event.dataTransfer)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer || !hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      // 빈 폴더만 놓았어도 부른다 — 받는 쪽이 "파일이 없다" 고 알린다.
      void filesFromDataTransfer(event.dataTransfer).then(onFiles);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [onFiles]);
  return {dragging};
}
