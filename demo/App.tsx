import {useCallback, useRef, useState} from 'react';

import {Toaster} from 'sonner';

import ClearDialog from '~/chrome/ClearDialog';
import DropOverlay from '~/chrome/DropOverlay';
import EmptyState from '~/chrome/EmptyState';
import {useIsDark} from '~/chrome/theme';
import TopBar from '~/chrome/TopBar';
import {useFileDrop} from '~/chrome/useFileDrop';

/** 데모 앱: 파일 · 폴더 · zip 을 놓으면 브라우저 메모리에서 미리 본다(docs/guides/demo-app.md). */
export default function App() {
  const dark = useIsDark();
  const [clearOpen, setClearOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const addFiles = () => fileInput.current?.click();

  // 파일 받기는 Phase 5 에서 붙인다.
  const onFiles = useCallback((_files: File[]) => {}, []);
  const {dragging} = useFileDrop(onFiles);

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <TopBar
        hasFiles={false}
        onAddFiles={addFiles}
        onClearAll={() => setClearOpen(true)}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        <EmptyState onAddFiles={addFiles} />
      </main>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        data-testid="file-input"
        onChange={e => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      {dragging && <DropOverlay />}
      <ClearDialog open={clearOpen} onOpenChange={setClearOpen} onConfirm={() => {}} />
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
