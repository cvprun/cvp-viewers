import {useMemo, useState} from 'react';

import {EditorView} from '@codemirror/view';
import CodeMirror from '@uiw/react-codemirror';

import {Button} from '@/ui/button';
import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {useSourceText} from '@/hooks/useSourceText';
import {useIsDarkTheme} from '@/hooks/useIsDarkTheme';
import {languageById, languageForName} from '@/lib/code-languages';

import PaneStatus from '@/components/panes/PaneStatus';
import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';
import ReadMoreBar from '@/components/panes/ReadMoreBar';

import type {Extension} from '@codemirror/state';

/** 처음에 읽는 양. 부분 읽기라 파일 크기와 무관하게 첫 화면이 바로 표시된다. */
export const TEXT_INITIAL_BYTES = 2 * 1024 * 1024;
/** "전부 읽기" 가 감당하는 상한. 이보다 크면 더 읽기만 제공한다. */
export const TEXT_MAX_BYTES = 64 * 1024 * 1024;

/**
 * 텍스트·소스코드 뷰어.
 *
 * 코드 에디터 앱과 같은 언어 표(`lib/code-languages.ts`)를 쓴다 — 같은 파일이
 * 한쪽에서는 강조되고 다른 쪽에서는 plaintext 로 표시되는 일이 없어야 한다.
 */
export default function TextPane({source, ctx, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const dark = useIsDarkTheme();
  const [wrap, setWrap] = useState(true);

  const {text, truncated, loading, error, loadedBytes, readMore, readAll} =
    useSourceText(source, {initialBytes: TEXT_INITIAL_BYTES, maxBytes: TEXT_MAX_BYTES});

  const language = useMemo(() => languageById(languageForName(ctx.name)), [ctx.name]);
  const extensions = useMemo<Extension[]>(() => {
    const list: Extension[] = [EditorView.editable.of(false)];
    if (language.extension) {
      list.push(language.extension());
    }
    if (wrap) {
      list.push(EditorView.lineWrapping);
    }
    return list;
  }, [language, wrap]);

  if (loading || error) {
    return <PaneStatus loading={loading} error={error} />;
  }

  return (
    <div className="flex h-full flex-col">
      <PaneToolbarSlot slot={toolbarSlot}>
        <div className="flex items-center gap-3">
          <Button
            variant={wrap ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setWrap(prev => !prev)}
            aria-pressed={wrap}
          >
            {t('fileBrowser.wrap')}
          </Button>
          <span className="text-xs text-muted-foreground">{language.id}</span>
        </div>
      </PaneToolbarSlot>

      <div className="min-h-0 flex-1 overflow-auto">
        <CodeMirror
          value={text}
          readOnly
          extensions={extensions}
          theme={dark ? 'dark' : 'light'}
          basicSetup={{lineNumbers: true, foldGutter: true, highlightActiveLine: false}}
        />
      </div>

      <ReadMoreBar
        loadedBytes={loadedBytes}
        totalBytes={source.size}
        truncated={truncated}
        onReadMore={readMore}
        onReadAll={readAll}
        readAllLimit={TEXT_MAX_BYTES}
      />
    </div>
  );
}
