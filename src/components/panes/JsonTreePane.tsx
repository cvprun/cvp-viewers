import {useMemo, useState} from 'react';

import {Button} from '@/ui/button';
import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {useSourceText} from '@/hooks/useSourceText';

import JsonNode from '@/components/panes/JsonNode';
import PaneStatus from '@/components/panes/PaneStatus';
import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';
import ReadMoreBar from '@/components/panes/ReadMoreBar';

export const JSON_MAX_BYTES = 32 * 1024 * 1024;

interface Parsed {
  value: unknown;
  /** 파싱 실패 사유. 잘린 앞부분이면 원문을 보여 준다. */
  failed: boolean;
}

function parse(text: string): Parsed {
  try {
    return {value: JSON.parse(text) as unknown, failed: false};
  } catch {
    return {value: null, failed: true};
  }
}

/**
 * JSON 뷰어. 트리로 접었다 펴고, 원문(들여쓰기)도 볼 수 있다.
 *
 * 구 `json` 뷰어의 pretty print 는 여기 "원문" 모드로 흡수했다.
 */
export default function JsonTreePane({source, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const [showSource, setShowSource] = useState(false);

  const {text, truncated, loading, error, loadedBytes, readMore, readAll} =
    useSourceText(source, {initialBytes: JSON_MAX_BYTES, maxBytes: JSON_MAX_BYTES});

  const parsed = useMemo(() => parse(text), [text]);
  const pretty = useMemo(
    () => (parsed.failed ? text : JSON.stringify(parsed.value, null, 2)),
    [parsed, text]
  );

  if (loading || error) {
    return <PaneStatus loading={loading} error={error} />;
  }

  const asTree = !showSource && !parsed.failed;

  return (
    <div className="flex h-full flex-col">
      <PaneToolbarSlot slot={toolbarSlot}>
        {!parsed.failed && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSource(prev => !prev)}
          >
            {showSource ? t('fileBrowser.showRendered') : t('fileBrowser.showSource')}
          </Button>
        )}
      </PaneToolbarSlot>

      <div className="min-h-0 flex-1 overflow-auto p-4 font-mono text-sm">
        {asTree ? (
          <JsonNode name={null} value={parsed.value} depth={0} defaultOpen />
        ) : (
          <pre className="whitespace-pre-wrap break-words">{pretty}</pre>
        )}
      </div>

      <ReadMoreBar
        loadedBytes={loadedBytes}
        totalBytes={source.size}
        truncated={truncated}
        onReadMore={readMore}
        onReadAll={readAll}
        readAllLimit={JSON_MAX_BYTES}
      />
    </div>
  );
}
