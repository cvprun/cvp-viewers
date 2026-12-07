import {cn} from '@/ui/cn';

interface ShimmerBlockProps {
  /** 크기 · 모서리 · 표시 방식. 기본은 `block`, 글줄 안이면 `inline-block` 을 준다. */
  className?: string;
  /** `surface` — 카드 · 페이지 바탕(테마 토큰). `terminal` — 로그 터미널(#09090b) 위. */
  tone?: 'surface' | 'terminal';
  /** 여러 막대가 한꺼번에 움직이지 않게 늦출 시간(ms). */
  delayMs?: number;
  /** 테스트가 막대 하나를 집을 때. */
  'data-testid'?: string;
}

/**
 * 로딩 골격의 막대 하나. 결과가 들어올 자리에 같은 크기로 두고 밝은 띠를 흘린다.
 * 움직임은 `index.css` 의 `.skeleton-shimmer` 가 맡고, 움직임 줄이기 설정이면 멈춘다.
 * 보조 기술에는 보이지 않는다 — 무엇을 기다리는지는 둘레의 `role="status"` 문구가 알린다.
 */
export default function ShimmerBlock({
  className,
  tone = 'surface',
  delayMs,
  'data-testid': testId,
}: ShimmerBlockProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="shimmer"
      data-testid={testId}
      className={cn(
        'block rounded skeleton-shimmer',
        tone === 'terminal' && 'skeleton-shimmer-terminal',
        className
      )}
      style={delayMs ? {animationDelay: `${delayMs}ms`} : undefined}
    />
  );
}
