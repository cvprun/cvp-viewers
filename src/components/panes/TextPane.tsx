import {useEffect, useMemo, useState} from 'react';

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
 * 언어는 확장자로 정하고(`lib/code-languages.ts`), 그 언어 모듈은 파일을 열 때 받는다.
 */
export default function TextPane({source, ctx, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const dark = useIsDarkTheme();
  const [wrap, setWrap] = useState(true);

  const {text, truncated, loading, error, loadedBytes, readMore, readAll} =
    useSourceText(source, {initialBytes: TEXT_INITIAL_BYTES, maxBytes: TEXT_MAX_BYTES});

  const language = useMemo(() => languageById(languageForName(ctx.name)), [ctx.name]);
  // 언어 모듈은 그 언어의 파일을 열 때 받는다. 받는 동안은 강조 없이 글을 보인다.
  const [highlight, setHighlight] = useState<{id: string; ext: Extension} | null>(null);
  useEffect(() => {
    const {id, load} = language;
    if (!load) return;
    let live = true;
    load().then(
      ext => live && setHighlight({id, ext}),
      // 조각을 받지 못하면(망 끊김) 강조 없이 둔다. 글은 이미 보인다.
      () => {}
    );
    return () => {
      live = false;
    };
  }, [language]);
  const languageExt = highlight?.id === language.id ? highlight.ext : null;

  const extensions = useMemo<Extension[]>(() => {
    const list: Extension[] = [EditorView.editable.of(false)];
    if (languageExt) {
      list.push(languageExt);
    }
    if (wrap) {
      list.push(EditorView.lineWrapping);
    }
    return list;
  }, [languageExt, wrap]);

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
