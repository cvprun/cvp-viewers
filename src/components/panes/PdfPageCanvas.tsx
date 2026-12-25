import {useEffect, useRef, useState} from 'react';

import type {PDFDocumentProxy} from 'pdfjs-dist';

import {useViewersI18n} from '@/i18n/useViewersI18n';

export interface PdfPageCanvasProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  /** 화면 근처라 실제로 그려야 하는지. */
  active: boolean;
  /** 이 페이지가 화면에 들어왔을 때. */
  onVisible?: () => void;
}

/**
 * PDF 한 페이지.
 *
 * 화면 근처가 아니면 자리(빈 상자)만 잡고 그리지 않는다. 페이지마다 캔버스를
 * 만들어 두면 수백 쪽짜리 문서에서 메모리가 먼저 무너진다.
 */
export default function PdfPageCanvas({
  doc,
  pageNumber,
  scale,
  active,
  onVisible,
}: PdfPageCanvasProps) {
  const {t} = useViewersI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{width: number; height: number} | null>(null);

  // 화면에 들어오면 알린다(페이지 번호 표시가 스크롤을 따라간다).
  useEffect(() => {
    const node = holderRef.current;
    if (!node || !onVisible || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          onVisible();
        }
      },
      {threshold: 0.5}
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [onVisible]);

  useEffect(() => {
    let cancelled = false;
    let task: {cancel(): void} | null = null;

    const draw = async () => {
      const pdfPage = await doc.getPage(pageNumber);
      const viewport = pdfPage.getViewport({scale});
      if (cancelled) {
        return;
      }
      setSize({width: viewport.width, height: viewport.height});

      const canvas = canvasRef.current;
      if (!active || !canvas) {
        return;
      }
      const context = canvas.getContext('2d');
      if (!context) {
        return;
      }
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const render = pdfPage.render({canvas, canvasContext: context, viewport});
      task = render;
      await render.promise;
    };

    draw().catch(() => {
      // 렌더 취소·페이지 실패는 화면 하나가 비는 것으로 충분하다.
    });

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, scale, active]);

  return (
    <div
      ref={holderRef}
      data-pdf-page={pageNumber}
      className="bg-background shadow-sm"
      style={size ? {width: size.width, height: size.height} : undefined}
    >
      {active && (
        <canvas
          ref={canvasRef}
          aria-label={t('fileBrowser.pdf.pageLabel', {page: pageNumber})}
        />
      )}
    </div>
  );
}
