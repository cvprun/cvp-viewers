import type {MutableRefObject} from 'react';

import {act, fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import ImageViewer from '@/components/ImageViewer';

// 변환 행렬 scale(...) 값을 추출한다.
function getScale(img: HTMLElement): number {
  const transform = img.style.transform;
  const m = transform.match(/scale\(([\d.]+)\)/);
  return m ? Number(m[1]) : 1;
}

describe('ImageViewer', () => {
  it('renders the image with alt text', () => {
    render(<ImageViewer src="blob:test" alt="photo.png" />);
    expect(screen.getByAltText('photo.png')).toBeInTheDocument();
  });

  it('shows zoom controls and a 100% level by default', () => {
    render(<ImageViewer src="blob:test" alt="x" />);
    expect(
      screen.getByRole('button', {name: 'imageViewer.zoomIn'})
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'imageViewer.zoomOut'})
    ).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('zooms in when the zoom-in button is clicked', () => {
    render(<ImageViewer src="blob:test" alt="x" />);
    const img = screen.getByAltText('x');
    expect(getScale(img)).toBeCloseTo(1, 2);

    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.zoomIn'}));
    expect(getScale(img)).toBeGreaterThan(1);
  });

  it('zooms out when the zoom-out button is clicked', () => {
    render(<ImageViewer src="blob:test" alt="x" />);
    const img = screen.getByAltText('x');

    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.zoomOut'}));
    expect(getScale(img)).toBeLessThan(1);
  });

  it('resets zoom back to 100% via the level button', () => {
    render(<ImageViewer src="blob:test" alt="x" />);
    const img = screen.getByAltText('x');

    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.zoomIn'}));
    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.zoomIn'}));
    expect(getScale(img)).toBeGreaterThan(1);

    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.reset'}));
    expect(getScale(img)).toBeCloseTo(1, 2);
  });

  it('rotates the image when the rotate button is clicked', () => {
    render(<ImageViewer src="blob:test" alt="x" />);
    const img = screen.getByAltText('x');
    expect(img.style.transform).toContain('rotate(0deg)');

    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.rotateRight'}));
    expect(img.style.transform).toContain('rotate(90deg)');

    fireEvent.click(screen.getByRole('button', {name: 'imageViewer.rotateLeft'}));
    expect(img.style.transform).toContain('rotate(0deg)');
  });

  it('zooms in with the keyboard "+" shortcut', () => {
    const {container} = render(<ImageViewer src="blob:test" alt="x" />);
    const viewport = container.firstElementChild as HTMLElement;
    const img = screen.getByAltText('x');

    fireEvent.keyDown(viewport, {key: '+'});
    expect(getScale(img)).toBeGreaterThan(1);

    fireEvent.keyDown(viewport, {key: '0'});
    expect(getScale(img)).toBeCloseTo(1, 2);
  });
});

describe('ImageViewer arrow intercept', () => {
  it('leaves arrows to the shell at the original size', () => {
    const ref = {current: null} as MutableRefObject<
      ((dir: 'left' | 'right') => boolean) | null
    >;
    render(<ImageViewer src="blob:test" alt="x" arrowInterceptRef={ref} />);

    expect(ref.current).toBeTypeOf('function');
    // scale === 1 이면 넘겨보기가 우선이다.
    expect(ref.current?.('right')).toBe(false);
  });

  it('swallows arrows to pan once the image is zoomed in', () => {
    const ref = {current: null} as MutableRefObject<
      ((dir: 'left' | 'right') => boolean) | null
    >;
    render(<ImageViewer src="blob:test" alt="x" arrowInterceptRef={ref} />);

    fireEvent.click(screen.getByLabelText('imageViewer.zoomIn'));

    let swallowed = false;
    act(() => {
      swallowed = ref.current?.('right') ?? false;
    });
    expect(swallowed).toBe(true);
  });

  it('clears the intercept when it unmounts', () => {
    const ref = {current: null} as MutableRefObject<
      ((dir: 'left' | 'right') => boolean) | null
    >;
    const {unmount} = render(
      <ImageViewer src="blob:test" alt="x" arrowInterceptRef={ref} />
    );
    unmount();
    expect(ref.current).toBeNull();
  });

  it('does not pan on its own arrow keys while the shell owns them', () => {
    const ref = {current: null} as MutableRefObject<
      ((dir: 'left' | 'right') => boolean) | null
    >;
    const {container} = render(
      <ImageViewer src="blob:test" alt="x" arrowInterceptRef={ref} />
    );
    const img = screen.getByAltText('x');
    const before = img.style.transform;
    fireEvent.keyDown(container.firstChild as HTMLElement, {key: 'ArrowRight'});
    expect(img.style.transform).toBe(before);
  });
});
