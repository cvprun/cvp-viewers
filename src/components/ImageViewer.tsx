import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import {
  Maximize,
  Maximize2,
  Minimize,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Scan,
} from 'lucide-react';

import Hint from '@/ui/Hint';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {cn} from '@/ui/cn';

interface ImageViewerProps {
  src: string;
  alt?: string;
  /**
   * 셸이 화살표 키를 소유할 때 쓰는 통로.
   *
   * 확대된 상태에서만 팬으로 소비하고 `true` 를 돌려준다 — 원래 크기에서는
   * 화살표가 형제 파일 이동이어야 만화처럼 넘겨볼 수 있다. 이 ref 가 주어지면
   * 뷰어는 자기 키 핸들러에서 화살표를 처리하지 않는다(이중 팬 방지).
   */
  arrowInterceptRef?: MutableRefObject<((dir: 'left' | 'right') => boolean) | null>;
  className?: string;
}

const MIN_SCALE = 0.1;
const MAX_SCALE = 40;
const ZOOM_STEP = 1.2;
const WHEEL_ZOOM_INTENSITY = 0.0015;

interface Transform {
  scale: number;
  // 컨테이너 중심 기준 이미지 평행이동(px)
  x: number;
  y: number;
  rotation: number;
}

const IDENTITY: Transform = {scale: 1, x: 0, y: 0, rotation: 0};

function clampScale(scale: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
}

/**
 * 확대/축소/이동/회전을 지원하는 이미지 뷰어.
 * - 휠/버튼/더블클릭/핀치로 확대·축소(커서·핀치 중심 유지)
 * - 드래그로 이동, 90° 단위 회전
 * - 화면 맞춤(fit) / 원본 크기(1:1) / 초기화
 * - 전체화면, 키보드 단축키(+,-,0,1,화살표,r,f)
 */
export default function ImageViewer({
  src,
  alt = '',
  arrowInterceptRef,
  className,
}: ImageViewerProps) {
  const {t} = useViewersI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [transform, setTransform] = useState<Transform>(IDENTITY);
  const [loaded, setLoaded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // 활성 포인터 추적(드래그/핀치 판별)
  const pointersRef = useRef<Map<number, {x: number; y: number}>>(new Map());
  // 핀치 시작 시점의 두 손가락 거리/스케일
  const pinchRef = useRef<{dist: number; scale: number} | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pinching, setPinching] = useState(false);

  // src가 바뀌면 변환 초기화 (렌더 중 이전 값과 비교하는 React 권장 패턴)
  const [prevSrc, setPrevSrc] = useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setTransform(IDENTITY);
    setLoaded(false);
  }

  // ---------------------------------------------------------------------
  // 줌 헬퍼: 컨테이너 내 한 점(px, 컨테이너 좌상단 기준)을 고정한 채 스케일 변경
  // ---------------------------------------------------------------------
  // 컨테이너 중심을 고정점으로 배율 변경(버튼/키보드용)
  const zoomByFactor = useCallback((factor: number) => {
    setTransform(prev => ({...prev, scale: clampScale(prev.scale * factor)}));
  }, []);

  // ---------------------------------------------------------------------
  // 맞춤 / 원본 / 초기화
  // ---------------------------------------------------------------------
  const reset = useCallback(() => setTransform(IDENTITY), []);

  const actualSize = useCallback(() => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img) {
      return;
    }
    const rect = container.getBoundingClientRect();
    // 컨테이너에 맞춰진 표시 크기 대비 원본 픽셀 크기 배율을 scale로 적용
    const displayed = Math.min(
      rect.width / img.naturalWidth,
      rect.height / img.naturalHeight
    );
    const targetScale = displayed > 0 ? 1 / displayed : 1;
    setTransform(prev => ({...prev, scale: clampScale(targetScale), x: 0, y: 0}));
  }, []);

  const rotate = useCallback((delta: number) => {
    setTransform(prev => ({...prev, rotation: prev.rotation + delta}));
  }, []);

  // ---------------------------------------------------------------------
  // 전체화면
  // ---------------------------------------------------------------------
  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void container.requestFullscreen().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // ---------------------------------------------------------------------
  // 휠 줌 — 커서 위치(clientX/Y)를 고정점으로 배율 변경
  // React onWheel은 passive라 preventDefault가 안 먹으므로 네이티브로 직접 등록한다.
  // ---------------------------------------------------------------------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const listener = (e: WheelEvent) => {
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const originX = e.clientX - rect.left;
      const originY = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * WHEEL_ZOOM_INTENSITY);
      const cx = originX - rect.width / 2;
      const cy = originY - rect.height / 2;
      setTransform(prev => {
        const next = clampScale(prev.scale * factor);
        const ratio = next / prev.scale;
        return {
          ...prev,
          scale: next,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    };
    container.addEventListener('wheel', listener, {passive: false});
    return () => container.removeEventListener('wheel', listener);
  }, []);

  // ---------------------------------------------------------------------
  // 포인터: 드래그 이동 + 핀치 줌
  // ---------------------------------------------------------------------
  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pointersRef.current.size === 1) {
      setDragging(true);
    } else if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setTransform(prev => {
        pinchRef.current = {dist, scale: prev.scale};
        return prev;
      });
      setDragging(false);
      setPinching(true);
    }
  }, []);

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    const prevPos = pointers.get(e.pointerId);
    if (!prevPos) {
      return;
    }
    const curr = {x: e.clientX, y: e.clientY};

    if (pointers.size >= 2) {
      // 핀치: 두 손가락 거리 비로 스케일, 중심점 고정
      pointers.set(e.pointerId, curr);
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const pinch = pinchRef.current;
      const container = containerRef.current;
      if (!pinch || !container || pinch.dist === 0) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const cx = midX - rect.width / 2;
      const cy = midY - rect.height / 2;
      setTransform(prev => {
        const next = clampScale((pinch.scale * dist) / pinch.dist);
        const ratio = next / prev.scale;
        return {
          ...prev,
          scale: next,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
      return;
    }

    // 단일 포인터 드래그 이동
    pointers.set(e.pointerId, curr);
    const dx = curr.x - prevPos.x;
    const dy = curr.y - prevPos.y;
    setTransform(prev => ({...prev, x: prev.x + dx, y: prev.y + dy}));
  }, []);

  const endPointer = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
      setPinching(false);
    }
    if (pointersRef.current.size === 0) {
      setDragging(false);
    }
  }, []);

  // 더블클릭: 확대 토글(원본 근처면 맞춤으로)
  const handleDoubleClick = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const rect = container.getBoundingClientRect();
    const originX = e.clientX - rect.left;
    const originY = e.clientY - rect.top;
    setTransform(prev => {
      if (prev.scale > 1.01) {
        return {...prev, scale: 1, x: 0, y: 0};
      }
      const next = clampScale(prev.scale * 2.5);
      const ratio = next / prev.scale;
      const cx = originX - rect.width / 2;
      const cy = originY - rect.height / 2;
      return {
        ...prev,
        scale: next,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  }, []);

  // ---------------------------------------------------------------------
  // 키보드 단축키
  // ---------------------------------------------------------------------
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }
      let handled = true;
      const PAN = 40;
      switch (e.key) {
        case '+':
        case '=':
          zoomByFactor(ZOOM_STEP);
          break;
        case '-':
        case '_':
          zoomByFactor(1 / ZOOM_STEP);
          break;
        case '0':
          reset();
          break;
        case '1':
          actualSize();
          break;
        case 'r':
          rotate(90);
          break;
        case 'R':
          rotate(-90);
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'ArrowLeft':
        case 'ArrowRight':
          // 셸이 화살표를 소유하면(팝업 안) 여기서 건드리지 않는다 — 같은 키로
          // 팬과 형제 이동이 동시에 일어난다.
          if (arrowInterceptRef) {
            handled = false;
            break;
          }
          setTransform(p => ({
            ...p,
            x: e.key === 'ArrowLeft' ? p.x + PAN : p.x - PAN,
          }));
          break;
        case 'ArrowUp':
          setTransform(p => ({...p, y: p.y + PAN}));
          break;
        case 'ArrowDown':
          setTransform(p => ({...p, y: p.y - PAN}));
          break;
        default:
          handled = false;
      }
      if (handled) {
        e.preventDefault();
      }
    },
    [zoomByFactor, reset, actualSize, rotate, toggleFullscreen, arrowInterceptRef]
  );

  // 확대 배율을 ref 로 미러링한다 — 인터셉트 함수가 오래된 클로저를 보면
  // 확대 상태에서도 형제 파일로 넘어가 버린다.
  const scaleRef = useRef(transform.scale);
  useEffect(() => {
    scaleRef.current = transform.scale;
  }, [transform.scale]);

  useEffect(() => {
    if (!arrowInterceptRef) {
      return;
    }
    arrowInterceptRef.current = dir => {
      if (scaleRef.current <= 1) {
        return false;
      }
      const PAN = 40;
      setTransform(p => ({...p, x: dir === 'left' ? p.x + PAN : p.x - PAN}));
      return true;
    };
    return () => {
      arrowInterceptRef.current = null;
    };
  }, [arrowInterceptRef]);

  const zoomPercent = Math.round(transform.scale * 100);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onDoubleClick={handleDoubleClick}
      className={cn(
        'group relative flex h-full w-full touch-none items-center justify-center overflow-hidden bg-muted/30 outline-none select-none',
        dragging
          ? 'cursor-grabbing'
          : transform.scale > 1
            ? 'cursor-grab'
            : 'cursor-default',
        className
      )}
      style={{
        // 투명 이미지 구분용 체커보드 패턴
        backgroundImage:
          'linear-gradient(45deg, rgba(0,0,0,0.04) 25%, transparent 25%, transparent 75%, rgba(0,0,0,0.04) 75%), linear-gradient(45deg, rgba(0,0,0,0.04) 25%, transparent 25%, transparent 75%, rgba(0,0,0,0.04) 75%)',
        backgroundSize: '24px 24px',
        backgroundPosition: '0 0, 12px 12px',
      }}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onLoad={() => setLoaded(true)}
        className="max-h-full max-w-full object-contain will-change-transform"
        style={{
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale}) rotate(${transform.rotation}deg)`,
          transition: dragging || pinching ? 'none' : 'transform 120ms ease-out',
        }}
      />

      {/* 컨트롤 바 */}
      <div
        className={cn(
          'absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/70 px-1.5 py-1 text-white shadow-lg backdrop-blur-sm transition-opacity duration-200',
          'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
        )}
        onDoubleClick={e => e.stopPropagation()}
        onPointerDown={e => e.stopPropagation()}
      >
        <IconButton
          onClick={() => zoomByFactor(1 / ZOOM_STEP)}
          label={t('imageViewer.zoomOut')}
        >
          <Minus className="h-4 w-4" />
        </IconButton>
        <Hint label={t('imageViewer.reset')}>
          <button
            type="button"
            onClick={reset}
            aria-label={t('imageViewer.reset')}
            className="min-w-14 rounded-full px-2 py-1 text-center text-xs font-medium tabular-nums hover:bg-white/15"
          >
            {zoomPercent}%
          </button>
        </Hint>
        <IconButton
          onClick={() => zoomByFactor(ZOOM_STEP)}
          label={t('imageViewer.zoomIn')}
        >
          <Plus className="h-4 w-4" />
        </IconButton>

        <span className="mx-1 h-5 w-px bg-white/20" />

        <IconButton onClick={reset} label={t('imageViewer.fitToScreen')}>
          <Scan className="h-4 w-4" />
        </IconButton>
        <IconButton onClick={actualSize} label={t('imageViewer.actualSize')}>
          <Maximize2 className="h-4 w-4" />
        </IconButton>

        <span className="mx-1 h-5 w-px bg-white/20" />

        <IconButton onClick={() => rotate(-90)} label={t('imageViewer.rotateLeft')}>
          <RotateCcw className="h-4 w-4" />
        </IconButton>
        <IconButton onClick={() => rotate(90)} label={t('imageViewer.rotateRight')}>
          <RotateCw className="h-4 w-4" />
        </IconButton>

        <span className="mx-1 h-5 w-px bg-white/20" />

        <IconButton
          onClick={toggleFullscreen}
          label={
            fullscreen
              ? t('imageViewer.exitFullscreen')
              : t('imageViewer.enterFullscreen')
          }
        >
          {fullscreen ? (
            <Minimize className="h-4 w-4" />
          ) : (
            <Maximize className="h-4 w-4" />
          )}
        </IconButton>
      </div>

      {!loaded && (
        <div
          aria-hidden="true"
          className="skeleton-shimmer-faint pointer-events-none absolute inset-0"
        />
      )}
    </div>
  );
}

function IconButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Hint label={label}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="flex h-8 w-8 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white"
      >
        {children}
      </button>
    </Hint>
  );
}
