import {useCallback, useEffect, useRef, useState} from 'react';

import {Button} from '@/ui/button';
import {Input} from '@/ui/input';
import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {errorMessage} from '@/lib/errors';

import PaneStatus from '@/components/panes/PaneStatus';
import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';
import PdfPageCanvas from '@/components/panes/PdfPageCanvas';

import type {PDFDocumentLoadingTask, PDFDocumentProxy} from 'pdfjs-dist';

/**
 * pdf.js 가 한 번에 받아 가는 조각 크기. 소스 계층의 청크와 맞춰 둔다 —
 * 두 층이 서로 다른 크기로 자르면 같은 바이트를 두 번 받는다.
 */
const RANGE_CHUNK_SIZE = 256 * 1024;

/** 화면에 실제로 그리는 페이지 수(현재 ± 1). */
const RENDER_WINDOW = 1;

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;

/**
 * PDF 뷰어.
 *
 * pdf.js 가 스스로 HTTP Range 로 필요한 조각만 받는다 — 200MB 문서라도 첫
 * 페이지를 보는 데 몇 MB 면 된다. 그래서 `input` 이 `bytes` 가 아니라 `url` 이다.
 */
export default function PdfPane({source, objectUrl, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const scrollRef = useRef<HTMLDivElement>(null);

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1);

  // 다른 문서로 바뀌면 이전 문서 · 오류 · 쪽을 비운다(렌더 중 상태 조정. 효과 안에서 곧바로 바꾸지 않는다).
  const [shownUrl, setShownUrl] = useState(objectUrl);
  if (shownUrl !== objectUrl) {
    setShownUrl(objectUrl);
    setDoc(null);
    setError(null);
    setPage(1);
  }

  useEffect(() => {
    if (!objectUrl) {
      return;
    }
    let cancelled = false;
    // 문서가 아니라 **로딩 작업**이 네트워크와 워커를 쥐고 있다 — 정리는 이쪽이다.
    let task: PDFDocumentLoadingTask | null = null;

    const load = async () => {
      // 워커는 번들러가 자산으로 함께 내보내도록 `?url` 로 가져온다(CDN 을 타지 않는다). 라이브러리 빌드는
      // 이 가져오기를 묶지 않고 소비자의 Vite 가 푼다(docs/guides/publishing.md "워커 · wasm").
      // `new URL('pdfjs-dist/…', import.meta.url)` 로 두면 라이브러리 빌드가 워커를 `data:` 주소로 박아 넣는다.
      const [pdfjs, {default: workerSrc}] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

      const loading = pdfjs.getDocument({
        url: objectUrl,
        rangeChunkSize: RANGE_CHUNK_SIZE,
        // 문서를 열자마자 전체를 끌어오지 않는다 — 이 뷰어의 존재 이유다.
        disableAutoFetch: true,
        disableStream: false,
      });
      task = loading;
      const document_ = await loading.promise;
      if (cancelled) {
        void loading.destroy();
        return;
      }
      setDoc(document_);
    };

    load().catch((e: unknown) => {
      if (!cancelled) {
        setError(errorMessage(e));
      }
    });

    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [objectUrl]);

  const goToPage = useCallback(
    (target: number) => {
      if (!doc) {
        return;
      }
      const clamped = Math.min(Math.max(1, target), doc.numPages);
      setPage(clamped);
      scrollRef.current
        ?.querySelector(`[data-pdf-page="${clamped}"]`)
        ?.scrollIntoView({block: 'start'});
    },
    [doc]
  );

  const zoomBy = useCallback((direction: 1 | -1) => {
    setScale(prev => {
      const index = ZOOM_STEPS.findIndex(step => step >= prev);
      const next = index + direction;
      return ZOOM_STEPS[Math.min(Math.max(0, next), ZOOM_STEPS.length - 1)] ?? prev;
    });
  }, []);

  if (error) {
    return <PaneStatus error={error} />;
  }
  if (!doc) {
    return <PaneStatus loading />;
  }

  return (
    <>
      <PaneToolbarSlot slot={toolbarSlot}>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => goToPage(page - 1)}>
            {t('fileBrowser.pdf.prevPage')}
          </Button>
          <Input
            type="number"
            min={1}
            max={doc.numPages}
            value={page}
            onChange={event => goToPage(Number(event.target.value))}
            className="h-8 w-16 text-center"
            aria-label={t('fileBrowser.pdf.page')}
          />
          <span className="text-xs tabular-nums text-muted-foreground">
            / {doc.numPages}
          </span>
          <Button variant="ghost" size="sm" onClick={() => goToPage(page + 1)}>
            {t('fileBrowser.pdf.nextPage')}
          </Button>

          <span className="ml-4 flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => zoomBy(-1)}>
              −
            </Button>
            <span className="w-12 text-center text-xs tabular-nums text-muted-foreground">
              {Math.round(scale * 100)}%
            </span>
            <Button variant="ghost" size="sm" onClick={() => zoomBy(1)}>
              +
            </Button>
          </span>
        </div>
      </PaneToolbarSlot>

      <div
        ref={scrollRef}
        className="h-full overflow-auto bg-muted/40 p-4"
        aria-label={source.name}
      >
        <div className="mx-auto flex w-fit flex-col gap-4">
          {Array.from({length: doc.numPages}, (_, i) => i + 1).map(pageNumber => (
            <PdfPageCanvas
              key={pageNumber}
              doc={doc}
              pageNumber={pageNumber}
              scale={scale}
              // 화면 근처가 아니면 실제로 그리지 않는다 — 페이지마다 캔버스를
              // 만들면 큰 문서에서 메모리가 무너진다.
              active={Math.abs(pageNumber - page) <= RENDER_WINDOW}
              onVisible={() => setPage(pageNumber)}
            />
          ))}
        </div>
      </div>
    </>
  );
}
