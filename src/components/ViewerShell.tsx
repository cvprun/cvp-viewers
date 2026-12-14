import {
  createElement,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {MutableRefObject, ReactNode} from 'react';

import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  FileQuestion,
  Info,
  Loader2,
  PanelRight,
  Star,
} from 'lucide-react';
import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import ItemStrip from '@/components/ItemStrip';
import TransferStats from '@/components/TransferStats';
import type {ViewerExtension} from '@/components/types';
import {
  hasViewerComponent,
  preloadViewer,
  viewerComponent,
} from '@/components/viewer-components';
import {viewerIcon} from '@/components/viewer-icons';
import {
  ARROW_ACTIONS,
  isTypingTarget,
  resolveAction,
  type FileBrowserAction,
} from '@/constants/viewer-keys';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {errorMessage} from '@/lib/errors';
import {getPreviewMime} from '@/lib/file-preview';
import type {DownloadProgress, FileSource} from '@/lib/file-source';
import {formatBytes} from '@/lib/format';
import {
  fileTypeContext,
  pickInitialViewer,
  resolveViewers,
} from '@/lib/viewers/registry';
import type {
  FileTypeContext,
  ViewerDef,
  ViewerId,
  ViewerPreference,
} from '@/lib/viewers/registry';

export interface ViewerShellProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 열람 대상. */
  source?: FileSource | null;
  /** 현재 폴더의 형제 파일들. 화살표로 이 목록을 오간다. */
  items?: readonly FileSource[];
  /** `items` 안에서 `source` 의 위치. -1 이면 형제 탐색 UI 를 숨긴다. */
  index?: number;
  onIndexChange?: (index: number) => void;
  /** 판정 컨텍스트. 생략하면 소스에서 만든다(스니핑 없음). */
  typeContext?: FileTypeContext;
  /** 사용자가 지정한 기본 뷰어 규칙. */
  preferences?: readonly ViewerPreference[];
  onDownload?: () => void;
  onFileInfo?: () => void;
  /** 우측 정보 패널에 그릴 내용. 없으면 정보 토글을 숨긴다. */
  infoPanel?: ReactNode;
  /** 헤더 왼쪽 끝에 덧붙일 것(아카이브 인코딩 선택 등). */
  headerExtra?: ReactNode;
  /**
   * "아카이브로 보기" 를 골랐을 때. 아카이브는 팝업에서 보는 것이 아니라
   * 폴더로 들어가는 것이라, 셸이 뷰어를 바꾸는 대신 이 콜백에 넘긴다.
   * 주지 않으면 아카이브 항목을 후보에서 뺀다.
   */
  onEnterArchive?: () => void;
  /**
   * "이 종류의 기본 뷰어로 설정". 주지 않으면 그 항목을 숨긴다.
   * 확장자가 있으면 확장자 규칙, 없으면 mime 규칙으로 저장한다.
   */
  onSetDefaultViewer?: (
    matchKind: 'ext' | 'mime',
    pattern: string,
    viewerId: ViewerId
  ) => void;
  /**
   * host 가 더하는 뷰어(docs/guides/api.md "확장 뷰어"). 후보 계산 · 메뉴의 이름과 아이콘 ·
   * pane 적재가 내장 뷰어와 같은 길을 탄다. 내장 id 와 같은 id 는 그 내장 뷰어를 바꾼다.
   * 렌더마다 새 배열을 만들면 후보를 매번 다시 계산하므로 모듈 상수나 `useMemo` 로 준다.
   */
  extraViewers?: readonly ViewerExtension[];
  className?: string;
}

const NO_EXTENSIONS: readonly ViewerExtension[] = [];

/** 메뉴의 뷰어 아이콘. 확장이 준 것, 내장 뷰어의 것, 일반 파일 아이콘 순으로 고른다. */
function ViewerIcon({
  def,
  extensions,
}: {
  def: ViewerDef;
  extensions: readonly ViewerExtension[];
}) {
  const icon =
    extensions.find(ext => ext.def.id === def.id)?.icon ?? viewerIcon(def.id) ?? File;
  return createElement(icon, {className: 'h-4 w-4'});
}

/** 소스에서 판정 컨텍스트를 만든다. */
function contextFor(source: FileSource): FileTypeContext {
  return fileTypeContext(
    source.name,
    getPreviewMime(source.name, source.declaredMime),
    {
      size: source.size,
    }
  );
}

/** 스와이프로 인정하는 최소 이동 거리(px). */
const SWIPE_THRESHOLD_PX = 40;

interface LoadedPayload {
  sourceId: string;
  viewerId: ViewerId;
  objectUrl?: string;
  data?: ArrayBuffer;
}

/**
 * 파일 하나를 보는 팝업 — 파일 브라우저의 단일 진입점.
 *
 * 뷰어마다 다이얼로그를 따로 두던 구조(이미지·3D·포인트클라우드)를 하나로 합친
 * 것이다. 셸이 하는 일은 **적재와 틀**뿐이고, 그리는 일은 pane 이 한다. 적재
 * 방식은 레지스트리의 `input` 선언을 따른다:
 *
 * - `url`: 주소만 풀어 pane 에 넘긴다. 바이트가 JS 를 거치지 않는다.
 * - `range`: 소스를 그대로 넘긴다. pane 이 필요한 구간만 읽는다.
 * - `bytes`: 전체를 진행률과 함께 받아 넘긴다(3D 처럼 전부 필요한 뷰어).
 */
export default function ViewerShell({
  open = false,
  onOpenChange,
  source = null,
  items,
  index = -1,
  onIndexChange,
  typeContext,
  preferences,
  onDownload,
  onFileInfo,
  infoPanel,
  headerExtra,
  onEnterArchive,
  onSetDefaultViewer,
  extraViewers = NO_EXTENSIONS,
  className,
}: ViewerShellProps) {
  const {t} = useViewersI18n();
  // 레지스트리가 주는 라벨 키는 런타임 값이라 i18next 의 리터럴 키 타입에 안 맞는다.
  const tr = t as unknown as (key: string) => string;

  const ctx = useMemo(
    () => typeContext ?? (source ? contextFor(source) : null),
    [typeContext, source]
  );
  const extraDefs = useMemo(() => extraViewers.map(ext => ext.def), [extraViewers]);
  const viewers = useMemo(() => {
    // 컴포넌트가 없는 뷰어는 후보에서 뺀다. 아카이브는 "들어가기" 라 받을 곳이 있을 때만 둔다.
    const resolved = ctx
      ? resolveViewers(ctx, preferences, {extra: extraDefs}).filter(
          def => def.id === 'archive' || hasViewerComponent(def.id, extraViewers)
        )
      : [];
    return onEnterArchive ? resolved : resolved.filter(def => def.id !== 'archive');
  }, [ctx, preferences, onEnterArchive, extraDefs, extraViewers]);

  /** 메뉴에 보일 이름. 확장은 번역한 글자를, 내장 뷰어는 문구 키를 쓴다. */
  const labelOf = (def: ViewerDef) =>
    extraViewers.find(ext => ext.def.id === def.id)?.label ?? tr(def.labelKey);

  const [viewerId, setViewerId] = useState<ViewerId | null>(null);
  const [payload, setPayload] = useState<LoadedPayload | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 도구 모음은 pane 이 portal 로 그린다. 셸은 그릴 자리와 "있는지" 만 안다.
  const [toolbarNode, setToolbarNode] = useState<HTMLDivElement | null>(null);
  const [hasToolbar, setHasToolbar] = useState(false);
  const [stripOpen, setStripOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  // 뷰어가 화살표를 소비했는지 알려 주는 통로(확대된 이미지의 팬).
  const arrowInterceptRef: MutableRefObject<
    ((dir: 'left' | 'right') => boolean) | null
  > = useRef(null);

  // 소스가 바뀌면 뷰어 선택을 버린다(렌더 중 이전 값 비교 패턴 — 이펙트에서
  // 동기 setState 를 하면 이전 파일 화면이 한 프레임 남는다).
  //
  // 기준은 `id` 가 아니라 `locator` 다. `id` 에는 버전이 들어 있어 같은 파일의 새
  // 버전이 오면 값이 달라진다 — 그걸 기준으로 삼으면 고른 뷰어가 풀린다.
  const sourceKey = source ? (source.locator ?? source.id) : null;
  const [prevSourceKey, setPrevSourceKey] = useState<string | null>(sourceKey);
  if (prevSourceKey !== sourceKey) {
    setPrevSourceKey(sourceKey);
    setViewerId(null);
  }

  // 고른 적이 없으면 셸이 정한다(레지스트리 `pickInitialViewer`). 사용자가 그 종류의
  // 기본으로 지정한 뷰어가 있으면 그것이다.
  const active: ViewerDef | null =
    viewers.find(def => def.id === viewerId) ??
    (ctx ? pickInitialViewer(viewers, ctx, preferences) : null);

  // 소스·뷰어 조합이 바뀌면 적재 결과와 도구 모음을 같은 렌더에서 버린다.
  const loadKey = source && active ? `${source.id}::${active.id}` : '';
  const [prevLoadKey, setPrevLoadKey] = useState(loadKey);
  if (prevLoadKey !== loadKey) {
    setPrevLoadKey(loadKey);
    setPayload(null);
    setProgress(null);
    setError(null);
  }

  const tooLarge = !!source && !!active?.maxBytes && source.size > active.maxBytes;

  // 기본 뷰어는 확장자로 지정하는 편이 좁고 정확하다. 확장자가 없으면 mime 로.
  const defaultRule = useMemo(() => {
    if (!ctx) {
      return null;
    }
    if (ctx.ext) {
      return {matchKind: 'ext' as const, pattern: ctx.ext};
    }
    const mime = ctx.declaredMime || ctx.sniffedMime;
    return mime ? {matchKind: 'mime' as const, pattern: mime} : null;
  }, [ctx]);

  useEffect(() => {
    if (!open || !source || !active || tooLarge || source.unsupportedReason) {
      return;
    }
    let cancelled = false;

    const load: Promise<Partial<LoadedPayload>> =
      active.input === 'url'
        ? source.url().then(resolved => ({objectUrl: resolved.url}))
        : active.input === 'bytes'
          ? source
              .readAll(next => {
                if (!cancelled) {
                  setProgress(next);
                }
              })
              .then(data => ({data}))
          : // `range` pane 은 스스로 필요한 구간만 읽는다 — 셸은 바이트를 미리
            // 받지 않는다.
            Promise.resolve({});

    // pane 모듈은 마운트 전에 손에 쥔다. 이전 pane 이 표시된 채로 다음 pane 이
    // suspend 하면 React 가 이전 pane 을 붙들어 두고, 그 안의 `<video>` 는
    // 보이지 않아도 소리를 계속 낸다(viewer-components 참조).
    Promise.all([load, preloadViewer(active.id, extraViewers)])
      .then(([result]) => {
        if (!cancelled) {
          setPayload({sourceId: source.id, viewerId: active.id, ...result});
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(errorMessage(e));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, source, active, tooLarge, extraViewers]);

  const count = items?.length ?? 0;
  const canNavigate = index >= 0 && count > 1;

  const goTo = useCallback(
    (target: number) => {
      if (!onIndexChange || target < 0 || target >= count) {
        return;
      }
      onIndexChange(target);
    },
    [onIndexChange, count]
  );

  /** 형제로 한 칸 이동. 바 버튼처럼 뜻이 분명한 입력은 이것을 부른다. */
  const move = useCallback(
    (dir: 'left' | 'right') => {
      goTo(dir === 'left' ? index - 1 : index + 1);
    },
    [goTo, index]
  );

  /**
   * 방향 제스처(화살표 키·스와이프)로 한 칸 이동. 뷰어가 그 제스처를 자기 것으로
   * 쓰고 있으면(확대된 이미지의 팬) 넘기지 않는다. 바의 이전·다음 버튼은 제스처가
   * 아니므로 여기를 거치지 않는다 — 뷰어가 화살표를 가로챈다고 버튼까지 동작하지
   * 않으면 옆 파일로 갈 길이 없다.
   */
  const step = useCallback(
    (dir: 'left' | 'right') => {
      if (arrowInterceptRef.current?.(dir)) {
        return;
      }
      move(dir);
    },
    [move]
  );

  const runAction = useCallback(
    (action: FileBrowserAction) => {
      const arrow = ARROW_ACTIONS[action];
      if (arrow) {
        step(arrow);
        return;
      }
      switch (action) {
        case 'first':
          goTo(0);
          break;
        case 'last':
          goTo(count - 1);
          break;
        case 'toggleStrip':
          setStripOpen(prev => !prev);
          break;
        case 'toggleInfo':
          setInfoOpen(prev => !prev);
          break;
        case 'close':
          onOpenChange?.(false);
          break;
      }
    },
    [step, goTo, count, onOpenChange]
  );

  // 셸이 키보드를 소유한다. 뷰어마다 각자 잡으면 확대 상태에서 팬과 파일 이동이
  // 동시에 일어나거나 어느 쪽도 일어나지 않는다.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return;
      }
      const action = resolveAction(event);
      if (!action) {
        return;
      }
      event.preventDefault();
      runAction(action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, runAction]);

  const setToolbarPresent = useCallback((present: boolean) => {
    setHasToolbar(present);
  }, []);

  const toolbarSlot = useMemo(
    () => ({container: toolbarNode, setPresent: setToolbarPresent}),
    [toolbarNode, setToolbarPresent]
  );

  // 모바일에서는 좌우 스와이프로 넘긴다.
  const touchStartRef = useRef<{x: number; y: number} | null>(null);
  const handleTouchStart = useCallback((event: React.TouchEvent) => {
    const touch = event.touches[0];
    touchStartRef.current = touch ? {x: touch.clientX, y: touch.clientY} : null;
  }, []);
  const handleTouchEnd = useCallback(
    (event: React.TouchEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      const touch = event.changedTouches[0];
      if (!start || !touch) {
        return;
      }
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      // 세로로 더 많이 움직였으면 스크롤이지 넘김이 아니다.
      if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) {
        return;
      }
      step(dx > 0 ? 'left' : 'right');
    },
    [step]
  );

  const Pane = active ? viewerComponent(active.id, extraViewers) : undefined;
  // 적재가 끝난 뒤에만 pane 을 그린다 — `range` 뷰어도 모듈 선적재는 기다린다.
  // 그래야 파일을 넘길 때 이전 pane 이 같은 렌더에서 언마운트되고, 다음 pane 이
  // 그 자리에서 suspend 하지 않는다.
  const ready =
    !!payload &&
    !!source &&
    payload.sourceId === source.id &&
    payload.viewerId === active?.id;

  const renderBody = () => {
    if (!source || !ctx) {
      return null;
    }
    // 뷰어가 없는 파일(.xlsx 처럼 전용 뷰어가 없는 형식)이 도달하는 자리다.
    // 예전에는 헥스가 무조건 후보에 있어 여기 오지 않았는데, 바이트를 늘어놓는
    // 것은 답이 아니었다 — 읽을 것이 없고, 고치면 파일이 손상된다.
    if (!active || !Pane) {
      return (
        <div className="flex h-full items-center justify-center">
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <FileQuestion className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {t('filePreview.noPreview')}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('filePreview.noPreviewHint')}
            </p>
            <Button onClick={onDownload}>
              <Download />
              {t('filePreview.download')}
            </Button>
          </div>
        </div>
      );
    }
    if (source.unsupportedReason) {
      return (
        <div className="flex h-full items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <FileQuestion className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {source.unsupportedReason === 'encrypted'
                ? t('fileBrowser.entryEncrypted')
                : t('fileBrowser.entryCompression')}
            </p>
            {onDownload && (
              <Button variant="outline" onClick={onDownload}>
                <Download />
                {t('filePreview.download')}
              </Button>
            )}
          </div>
        </div>
      );
    }
    if (tooLarge) {
      return (
        <div className="flex h-full items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <FileQuestion className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {t('fileBrowser.tooLarge', {
                limit: formatBytes(active.maxBytes ?? 0),
              })}
            </p>
            <Button onClick={onDownload}>
              <Download />
              {t('filePreview.download')}
            </Button>
          </div>
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex h-full items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={onDownload}>
              <Download />
              {t('filePreview.download')}
            </Button>
          </div>
        </div>
      );
    }
    if (!ready) {
      return <ShellLoading progress={progress} label={t('filePreview.downloading')} />;
    }

    return (
      <Suspense
        fallback={<ShellLoading progress={null} label={t('filePreview.downloading')} />}
      >
        <Pane
          // 파일·뷰어가 바뀌면 pane 을 새로 마운트한다. 이전 파일의 상태가 남지 않는다.
          key={loadKey}
          source={source}
          ctx={ctx}
          objectUrl={payload?.objectUrl}
          data={payload?.data}
          toolbarSlot={toolbarSlot}
          arrowInterceptRef={arrowInterceptRef}
        />
      </Suspense>
    );
  };

  return (
    <Dialog open={open} onOpenChange={next => onOpenChange?.(next)}>
      <DialogContent
        /*
          `w-auto` 는 장식이 아니다. 기본 다이얼로그는 가운데 정렬 상자라 `w-full`
          을 달고 오는데, 그대로 두면 여기서 준 `inset-*` 과 겹쳐 `left + width`
          가 이기고 `right` 가 버려진다 — 너비가 화면 전체가 되어 오른쪽 여백이
          화면 밖으로 밀려 나간다(사이드바 항목이 잘려 보이던 원인). 너비를 인셋
          이 정하게 두어야 좌우가 대칭이 된다.
        */
        className={`fixed inset-2 flex w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden p-0 md:inset-4 ${className ?? ''}`}
        /*
          열릴 때 포커스를 대화상자 자신에 둔다. Radix 의 기본은 첫 버튼인데, 헤더의 버튼은 툴팁(`Hint`)을
          달고 있어 포커스만 받아도 툴팁이 나타난다. 툴팁은 대화상자 위의 층이라 첫 `Escape` 를 가져가고,
          뷰어는 두 번째 `Escape` 에야 닫힌다.
        */
        onOpenAutoFocus={event => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        {/*
          상·하단 바는 늘 켜 둔다. 무입력 3초 뒤 걷던 시절이 있었으나, 걷힌 자리가
          빈 띠로 남는 것과 별개로 **읽는 동안 제목과 도구가 사라지는 것 자체가
          문제**였다 — 글을 볼 때는 휠만 굴리지 마우스를 움직이지 않아 스스로
          돌아오지도 않는다.
        */}
        <DialogHeader
          data-testid="viewer-shell-header"
          className="flex-shrink-0 border-b px-4 py-3"
        >
          {/* 오른쪽 여백은 Dialog 가 스스로 그리는 닫기 버튼 자리다. */}
          <div className="flex items-start justify-between gap-3 pr-8">
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-base">
                {source?.name ?? ''}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {source?.path ? `/${source.path.replace(/\/$/, '')} · ` : ''}
                {source ? formatBytes(source.size) : ''}
                {ctx?.declaredMime ? ` · ${ctx.declaredMime}` : ''}
              </DialogDescription>
            </div>

            <div className="flex flex-shrink-0 items-center gap-1">
              {headerExtra}

              {/*
                후보가 하나뿐이어도 연다. 헥스가 무조건 폴백이던 시절에는 늘
                둘 이상이었지만, 이제 뷰어가 하나뿐인 파일(pdf 등)이 흔하다 —
                그때 메뉴째 사라지면 "무엇으로 보고 있는지" 와 "이 종류의 기본
                으로" 가 함께 사라진다.
              */}
              {viewers.length > 0 && active && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="gap-1">
                      <ViewerIcon def={active} extensions={extraViewers} />
                      <span className="hidden sm:inline">
                        {labelOf(active)} · {t('fileBrowser.mode.view')}
                      </span>
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {/* 내장 뷰어는 모두 보기다. 편집 확장이 생기면 이 자리에 묶음이 늘어난다. */}
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                      {t('fileBrowser.section.view')}
                    </DropdownMenuLabel>
                    {viewers.map(def => (
                      <DropdownMenuItem
                        key={def.id}
                        onSelect={() =>
                          def.id === 'archive'
                            ? onEnterArchive?.()
                            : setViewerId(def.id)
                        }
                        className="gap-2"
                      >
                        <ViewerIcon def={def} extensions={extraViewers} />
                        <span className="flex-1">{labelOf(def)}</span>
                        {def.id === active.id && <Check className="h-4 w-4" />}
                      </DropdownMenuItem>
                    ))}

                    {onSetDefaultViewer && ctx && defaultRule && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() =>
                            onSetDefaultViewer(
                              defaultRule.matchKind,
                              defaultRule.pattern,
                              active.id
                            )
                          }
                          className="gap-2"
                        >
                          <Star className="h-4 w-4" />
                          {t('fileBrowser.setDefault', {
                            pattern: defaultRule.pattern,
                          })}
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {canNavigate && (
                <Hint label={t('fileBrowser.keys.strip')}>
                  <Button
                    variant={stripOpen ? 'secondary' : 'ghost'}
                    size="icon"
                    onClick={() => setStripOpen(prev => !prev)}
                    aria-label={t('fileBrowser.keys.strip')}
                    aria-pressed={stripOpen}
                  >
                    <PanelRight className="h-4 w-4" />
                  </Button>
                </Hint>
              )}

              {(infoPanel || onFileInfo) && (
                <Hint label={t('projFiles.fileInfo.action')}>
                  <Button
                    variant={infoOpen ? 'secondary' : 'ghost'}
                    size="icon"
                    onClick={() =>
                      infoPanel ? setInfoOpen(prev => !prev) : onFileInfo?.()
                    }
                    aria-label={t('projFiles.fileInfo.action')}
                    aria-pressed={infoPanel ? infoOpen : undefined}
                  >
                    <Info className="h-4 w-4" />
                  </Button>
                </Hint>
              )}

              {onDownload && (
                <Hint label={t('filePreview.download')}>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onDownload}
                    aria-label={t('filePreview.download')}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                </Hint>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex min-h-0 flex-1">
          <div
            className="relative min-w-0 flex-1"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {renderBody()}
          </div>

          {stripOpen && items && items.length > 0 && (
            <aside className="w-56 flex-shrink-0 border-l bg-background/95">
              <ItemStrip items={items} index={index} onSelect={goTo} />
            </aside>
          )}

          {infoOpen && infoPanel && (
            <aside className="w-72 flex-shrink-0 space-y-3 overflow-y-auto border-l bg-background/95 p-4">
              {infoPanel}
              <TransferStats source={source} />
            </aside>
          )}
        </div>

        {/*
          바는 늘 DOM 에 둔다 — pane 의 portal 대상이 사라지면 도구를 그릴 곳이
          없어진다. 그릴 것이 없을 때만 감춘다.
        */}
        <div
          className={`flex flex-shrink-0 items-center gap-4 border-t bg-background/95 px-4 py-3 ${
            hasToolbar || canNavigate ? '' : 'hidden'
          }`}
        >
          <div ref={setToolbarNode} className="min-w-0 flex-1" />
          {/*
            이전·다음은 pane 위에 겹쳐 두지 않는다. 가장자리 오버레이는 그림에는
            무난했지만 편집기·표·3D 처럼 가장자리를 쓰는 앱을 가렸다. 바 안의
            카운터 양옆에 두어 앱 영역은 앱이 다 쓴다(키보드·스와이프는 그대로).
          */}
          {canNavigate && (
            <div className="flex flex-shrink-0 items-center gap-1">
              <Hint label={t('fileBrowser.keys.prev')}>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={index <= 0}
                  onClick={() => move('left')}
                  aria-label={t('fileBrowser.keys.prev')}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </Hint>
              <span className="min-w-12 text-center text-xs tabular-nums text-muted-foreground">
                {index + 1} / {count}
              </span>
              <Hint label={t('fileBrowser.keys.next')}>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={index >= count - 1}
                  onClick={() => move('right')}
                  aria-label={t('fileBrowser.keys.next')}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </Hint>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ShellLoading({
  progress,
  label,
}: {
  progress: DownloadProgress | null;
  label: string;
}) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-2">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{label}</p>
        {progress && (
          <p className="text-xs text-muted-foreground">
            {formatBytes(progress.loaded)}
            {progress.total ? ` / ${formatBytes(progress.total)}` : ''}
          </p>
        )}
      </div>
    </div>
  );
}
