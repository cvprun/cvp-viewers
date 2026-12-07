import {render} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import ShimmerBlock from '@/ui/ShimmerBlock';

function block(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('[data-slot="shimmer"]');
  if (!el) {
    throw new Error('shimmer block not rendered');
  }
  return el;
}

describe('ShimmerBlock', () => {
  it('is hidden from assistive technology', () => {
    const {container} = render(<ShimmerBlock />);
    expect(block(container)).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws a block with the surface shimmer by default', () => {
    const {container} = render(<ShimmerBlock />);
    const el = block(container);
    expect(el).toHaveClass('block', 'skeleton-shimmer');
    expect(el).not.toHaveClass('skeleton-shimmer-terminal');
  });

  it('switches to the terminal palette on the terminal tone', () => {
    const {container} = render(<ShimmerBlock tone="terminal" />);
    expect(block(container)).toHaveClass(
      'skeleton-shimmer',
      'skeleton-shimmer-terminal'
    );
  });

  it('delays the animation by delayMs', () => {
    const {container} = render(<ShimmerBlock delayMs={300} />);
    expect(block(container).style.animationDelay).toBe('300ms');
  });

  it('sets no delay when delayMs is absent', () => {
    const {container} = render(<ShimmerBlock />);
    expect(block(container).style.animationDelay).toBe('');
  });

  it('merges className and lets it replace the display', () => {
    const {container} = render(<ShimmerBlock className="inline-block h-3 w-24" />);
    const el = block(container);
    expect(el).toHaveClass('inline-block', 'h-3', 'w-24', 'skeleton-shimmer');
    expect(el).not.toHaveClass('block');
  });
});
