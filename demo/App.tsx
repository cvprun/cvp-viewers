import {useCallback, useRef, useState} from 'react';

import {useTranslation} from 'react-i18next';
import {Toaster, toast} from 'sonner';

import ClearDialog from '~/chrome/ClearDialog';
import DropOverlay from '~/chrome/DropOverlay';
import EmptyState from '~/chrome/EmptyState';
import {droppedFromFiles, type DroppedFile} from '~/chrome/files';
import {useIsDark} from '~/chrome/theme';
import TopBar from '~/chrome/TopBar';
import {useFileDrop} from '~/chrome/useFileDrop';
import {fetchSampleSet, type DemoSampleSet} from '~/intake/demo-samples';
import {ingest} from '~/intake/ingest';
import Browser from '~/screens/Browser';
import {
  clearAll,
  demoStore,
  useDemoState,
  type DemoState,
  type Store,
} from '~/store/tree';

export interface AppProps {
  /** 시험이 따로 만든 스토어를 준다. */
  store?: Store<DemoState>;
}

/** 데모 앱: 파일 · 폴더 · zip 을 놓으면 브라우저 메모리에서 미리 본다(docs/guides/demo-app.md). */
export default function App({store = demoStore}: AppProps) {
  const {t} = useTranslation();
  const dark = useIsDark();
  const state = useDemoState(store);
  const hasFiles = Object.keys(state.files).length > 0;
  const [clearOpen, setClearOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const addFiles = () => fileInput.current?.click();
  const addFolder = () => folderInput.current?.click();

  const onFiles = useCallback(
    (dropped: DroppedFile[]) => {
      let result = {added: 0, replaced: 0};
      store.setState(s => {
        const next = ingest(s, dropped);
        result = next;
        return next.state;
      });
      if (result.added + result.replaced === 0) {
        toast.warning(t('intake.nothing'));
      } else if (result.replaced > 0) {
        toast.success(t('intake.replaced', {count: result.replaced}));
      }
    },
    [store, t]
  );
  const {dragging} = useFileDrop(onFiles);

  const pickSample = (set: DemoSampleSet) =>
    fetchSampleSet(set)
      .then(onFiles)
      .catch(() => {
        toast.error(t('demoSamples.failed', {name: set.name}));
      });

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <TopBar
        hasFiles={hasFiles}
        onAddFiles={addFiles}
        onAddFolder={addFolder}
        onClearAll={() => setClearOpen(true)}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        {hasFiles ? (
          <Browser store={store} />
        ) : (
          <EmptyState onAddFiles={addFiles} onPickSample={pickSample} />
        )}
      </main>
      {[
        {ref: fileInput, testId: 'file-input', folder: false},
        {ref: folderInput, testId: 'folder-input', folder: true},
      ].map(({ref, testId, folder}) => (
        <input
          key={testId}
          ref={ref}
          type="file"
          multiple
          hidden
          data-testid={testId}
          // 폴더를 고르면 안의 파일이 `webkitRelativePath`(고른 폴더부터의 경로)와 함께 온다.
          {...(folder ? {webkitdirectory: ''} : {})}
          onChange={e => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length > 0) onFiles(droppedFromFiles(files));
          }}
        />
      ))}
      {dragging && <DropOverlay />}
      <ClearDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        onConfirm={() => store.setState(clearAll)}
      />
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
