import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import {
  Check,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Settings,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';

import Hint from '@/ui/Hint';
import {useViewersI18n} from '@/i18n/useViewersI18n';
import {cn} from '@/ui/cn';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  className?: string;
  autoPlay?: boolean;
}

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SEEK_SMALL = 5;
const SEEK_LARGE = 10;
const CONTROLS_HIDE_DELAY = 2500;

// 초를 m:ss 또는 h:mm:ss 형태로 변환한다.
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s.toString().padStart(2, '0');
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${ss}`;
  }
  return `${m}:${ss}`;
}

/**
 * 유튜브 스타일 동영상 플레이어.
 * 자동 숨김 컨트롤바, 빨강 진행바+버퍼 표시, 볼륨/배속/PiP/전체화면,
 * 키보드 단축키(space/k, j/l, 화살표, m, f, 0-9)를 지원한다.
 * 전체화면에서도 메뉴가 보이도록 컨트롤은 컨테이너 내부에 직접 렌더한다.
 */
export default function VideoPlayer({
  src,
  poster,
  className,
  autoPlay = false,
}: VideoPlayerProps) {
  const {t} = useViewersI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [pipActive, setPipActive] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const supportsPip =
    typeof document !== 'undefined' && 'pictureInPictureEnabled' in document;

  // ---------------------------------------------------------------------
  // 컨트롤 자동 숨김
  // ---------------------------------------------------------------------
  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = setTimeout(() => {
      // 재생 중이고 메뉴/스크럽 상태가 아닐 때만 숨긴다.
      const video = videoRef.current;
      if (video && !video.paused && !settingsOpen && !scrubbing) {
        setControlsVisible(false);
      }
    }, CONTROLS_HIDE_DELAY);
  }, [settingsOpen, scrubbing]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  // 언마운트 때 재생을 명시적으로 끊는다. 브라우저는 문서에서 떨어진 `<video>`
  // 를 멈추지만 그 시점은 별도 태스크이고 브라우저마다 다르다. 다음 파일로
  // 넘어간 뒤 이전 소리가 남을 여지를 여기서 닫는다. StrictMode 는 정리를
  // 가짜로 한 번 더 실행하므로, 정말 문서에서 떨어졌을 때만 손댄다 — 붙어 있는
  // 엘리먼트를 멈추면 자동 재생이 멈춘다.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    return () => {
      queueMicrotask(() => {
        if (video.isConnected) {
          return;
        }
        video.pause();
        video.removeAttribute('src');
        video.load();
      });
    };
  }, []);

  // ---------------------------------------------------------------------
  // 재생 제어
  // ---------------------------------------------------------------------
  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (video.paused || video.ended) {
      void video.play();
    } else {
      video.pause();
    }
  }, []);

  const seekTo = useCallback((time: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) {
      return;
    }
    video.currentTime = Math.max(0, Math.min(time, video.duration));
  }, []);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (video) {
        seekTo(video.currentTime + delta);
      }
    },
    [seekTo]
  );

  const changeVolume = useCallback((next: number) => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, next));
    video.volume = clamped;
    video.muted = clamped === 0;
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    video.muted = !video.muted;
  }, []);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void container.requestFullscreen();
    }
  }, []);

  const togglePip = useCallback(() => {
    const video = videoRef.current;
    if (!video || !supportsPip) {
      return;
    }
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture();
    } else {
      void video.requestPictureInPicture().catch(() => undefined);
    }
  }, [supportsPip]);

  const changeRate = useCallback((next: number) => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = next;
    }
    setRate(next);
    setSettingsOpen(false);
  }, []);

  // ---------------------------------------------------------------------
  // video 이벤트 동기화
  // ---------------------------------------------------------------------
  const handleProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.buffered.length === 0) {
      return;
    }
    setBuffered(video.buffered.end(video.buffered.length - 1));
  }, []);

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // PiP 진입/이탈 이벤트는 React 합성 이벤트로 노출되지 않아 DOM에 직접 바인딩한다.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const onEnter = () => setPipActive(true);
    const onLeave = () => setPipActive(false);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, []);

  // ---------------------------------------------------------------------
  // 시크바 스크러빙
  // ---------------------------------------------------------------------
  const ratioFromPointer = useCallback((clientX: number, el: HTMLElement): number => {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0) {
      return 0;
    }
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const handleScrubPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      el.setPointerCapture(e.pointerId);
      setScrubbing(true);
      const ratio = ratioFromPointer(e.clientX, el);
      setHoverRatio(ratio);
      if (duration) {
        setCurrentTime(ratio * duration);
      }
    },
    [duration, ratioFromPointer]
  );

  const handleScrubPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const ratio = ratioFromPointer(e.clientX, el);
      setHoverRatio(ratio);
      if (scrubbing && duration) {
        // 드래그 중에는 표시 시간만 갱신하고 실제 seek은 미리보기로 적용한다.
        setCurrentTime(ratio * duration);
        seekTo(ratio * duration);
      }
    },
    [scrubbing, duration, ratioFromPointer, seekTo]
  );

  const handleScrubPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
      if (scrubbing && duration) {
        seekTo(ratioFromPointer(e.clientX, el) * duration);
      }
      setScrubbing(false);
    },
    [scrubbing, duration, ratioFromPointer, seekTo]
  );

  // ---------------------------------------------------------------------
  // 키보드 단축키
  // ---------------------------------------------------------------------
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      // 입력 요소에 포커스가 있으면 무시한다.
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }

      let handled = true;
      switch (e.key) {
        case ' ':
        case 'k':
          togglePlay();
          break;
        case 'j':
          seekBy(-SEEK_LARGE);
          break;
        case 'l':
          seekBy(SEEK_LARGE);
          break;
        case 'ArrowLeft':
          seekBy(-SEEK_SMALL);
          break;
        case 'ArrowRight':
          seekBy(SEEK_SMALL);
          break;
        case 'ArrowUp':
          changeVolume((videoRef.current?.volume ?? 0) + 0.1);
          break;
        case 'ArrowDown':
          changeVolume((videoRef.current?.volume ?? 0) - 0.1);
          break;
        case 'm':
          toggleMute();
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'Home':
          seekTo(0);
          break;
        case 'End':
          seekTo(duration);
          break;
        default:
          if (/^[0-9]$/.test(e.key) && duration) {
            seekTo((Number(e.key) / 10) * duration);
          } else {
            handled = false;
          }
      }
      if (handled) {
        e.preventDefault();
        showControls();
      }
    },
    [
      togglePlay,
      seekBy,
      seekTo,
      changeVolume,
      toggleMute,
      toggleFullscreen,
      duration,
      showControls,
    ]
  );

  const progressRatio = duration ? currentTime / duration : 0;
  const bufferedRatio = duration ? Math.min(1, buffered / duration) : 0;
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerMove={showControls}
      onMouseLeave={() => {
        if (playing && !settingsOpen) {
          setControlsVisible(false);
        }
      }}
      className={cn(
        'group relative flex h-full w-full items-center justify-center overflow-hidden bg-black outline-none select-none',
        !controlsVisible && playing && 'cursor-none',
        className
      )}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        autoPlay={autoPlay}
        playsInline
        className="h-full w-full"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => {
          setPlaying(true);
          setEnded(false);
          showControls();
        }}
        onPause={() => {
          setPlaying(false);
          setControlsVisible(true);
        }}
        onEnded={() => {
          setPlaying(false);
          setEnded(true);
          setControlsVisible(true);
        }}
        onTimeUpdate={e => {
          if (!scrubbing) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onLoadedMetadata={e => {
          setDuration(e.currentTarget.duration);
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
        }}
        onDurationChange={e => setDuration(e.currentTarget.duration)}
        onProgress={handleProgress}
        onVolumeChange={e => {
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
        }}
        onRateChange={e => setRate(e.currentTarget.playbackRate)}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
      />

      {/* 버퍼링 스피너 */}
      {waiting && !ended && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-white/90" />
        </div>
      )}

      {/* 중앙 재생/다시재생 오버레이 */}
      {!playing && !waiting && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={ended ? t('videoPlayer.replay') : t('videoPlayer.play')}
          className="absolute flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:scale-105 hover:bg-black/70"
        >
          {ended ? (
            <RotateCcw className="h-7 w-7" />
          ) : (
            <Play className="ml-0.5 h-8 w-8 fill-current" />
          )}
        </button>
      )}

      {/* 하단 컨트롤바 */}
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2 pt-8 transition-opacity duration-200',
          controlsVisible || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={e => e.stopPropagation()}
        onDoubleClick={e => e.stopPropagation()}
      >
        {/* 시크바 */}
        <div
          className="group/seek relative flex h-4 cursor-pointer touch-none items-center"
          onPointerDown={handleScrubPointerDown}
          onPointerMove={handleScrubPointerMove}
          onPointerUp={handleScrubPointerUp}
          onPointerLeave={() => {
            if (!scrubbing) {
              setHoverRatio(null);
            }
          }}
          role="slider"
          aria-label={t('videoPlayer.seek')}
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration)}
          aria-valuenow={Math.floor(currentTime)}
        >
          <div className="relative h-1 w-full rounded-full bg-white/30 transition-all group-hover/seek:h-1.5">
            {/* 버퍼 */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/50"
              style={{width: `${bufferedRatio * 100}%`}}
            />
            {/* 호버 미리보기 */}
            {hoverRatio !== null && (
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-white/40"
                style={{width: `${hoverRatio * 100}%`}}
              />
            )}
            {/* 재생 진행 */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-red-600"
              style={{width: `${progressRatio * 100}%`}}
            />
            {/* 핸들 */}
            <div
              className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-red-600 transition-transform group-hover/seek:scale-100"
              style={{left: `${progressRatio * 100}%`}}
            />
          </div>
          {/* 호버 시간 툴팁 */}
          {hoverRatio !== null && duration > 0 && (
            <div
              className="pointer-events-none absolute bottom-5 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums"
              style={{left: `${hoverRatio * 100}%`}}
            >
              {formatTime(hoverRatio * duration)}
            </div>
          )}
        </div>

        {/* 버튼 줄 */}
        <div className="mt-1 flex items-center gap-1 text-white">
          <ControlButton
            onClick={togglePlay}
            label={playing ? t('videoPlayer.pause') : t('videoPlayer.play')}
          >
            {playing ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : ended ? (
              <RotateCcw className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5 fill-current" />
            )}
          </ControlButton>

          {/* 볼륨 */}
          <div className="group/vol flex items-center">
            <ControlButton
              onClick={toggleMute}
              label={muted ? t('videoPlayer.unmute') : t('videoPlayer.mute')}
            >
              <VolumeIcon className="h-5 w-5" />
            </ControlButton>
            <div className="flex w-0 items-center overflow-hidden opacity-0 transition-all duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 group-focus-within/vol:w-20 group-focus-within/vol:opacity-100">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={e => changeVolume(Number(e.target.value))}
                aria-label={t('videoPlayer.volume')}
                className="mx-2 h-1 w-16 cursor-pointer accent-red-600"
              />
            </div>
          </div>

          {/* 시간 */}
          <span className="ml-1 text-xs font-medium tabular-nums">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          <div className="flex-1" />

          {/* 재생 속도 */}
          <div className="relative">
            <ControlButton
              onClick={() => setSettingsOpen(o => !o)}
              label={t('videoPlayer.settings')}
              active={settingsOpen}
            >
              <Settings className="h-5 w-5" />
            </ControlButton>
            {settingsOpen && (
              <div className="absolute bottom-10 right-0 min-w-32 rounded-lg bg-black/90 py-1 text-sm text-white shadow-lg backdrop-blur-sm">
                <p className="px-3 py-1 text-xs text-white/60">
                  {t('videoPlayer.playbackSpeed')}
                </p>
                {PLAYBACK_RATES.map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => changeRate(r)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-white/15"
                  >
                    <Check
                      className={cn(
                        'h-3.5 w-3.5',
                        r === rate ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    {r === 1 ? t('videoPlayer.normalSpeed') : `${r}×`}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* PiP */}
          {supportsPip && (
            <ControlButton
              onClick={togglePip}
              label={t('videoPlayer.pictureInPicture')}
              active={pipActive}
            >
              <PictureInPicture2 className="h-5 w-5" />
            </ControlButton>
          )}

          {/* 전체화면 */}
          <ControlButton
            onClick={toggleFullscreen}
            label={
              fullscreen
                ? t('videoPlayer.exitFullscreen')
                : t('videoPlayer.enterFullscreen')
            }
          >
            {fullscreen ? (
              <Minimize className="h-5 w-5" />
            ) : (
              <Maximize className="h-5 w-5" />
            )}
          </ControlButton>
        </div>
      </div>
    </div>
  );
}

function ControlButton({
  onClick,
  label,
  active,
  children,
}: {
  onClick: () => void;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Hint label={label}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white',
          active && 'text-white'
        )}
      >
        {children}
      </button>
    </Hint>
  );
}
