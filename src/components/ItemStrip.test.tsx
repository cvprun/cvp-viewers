import type {ReactElement} from 'react';

import {act, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {makeFakeSource} from '@/test/fake-source';
import ItemStrip from '@/components/ItemStrip';

const items = [
  makeFakeSource({name: 'a.txt', declaredMime: 'text/plain'}),
  makeFakeSource({
    name: 'b.png',
    declaredMime: 'image/png',
    previewUrl: 'https://s3/b',
  }),
  makeFakeSource({name: 'c.png', declaredMime: 'image/png'}),
];

/**
 * 썸네일(`StripThumbnail`)은 마운트 직후 `previewUrl()` 약속으로 주소를 받아 state 를
 * 바꾼다. 그 갱신이 가라앉은 뒤 돌려준다.
 */
async function renderStrip(ui: ReactElement) {
  const result = render(ui);
  await act(async () => {});
  return result;
}

describe('ItemStrip', () => {
  it('lists every item by name', async () => {
    await renderStrip(<ItemStrip items={items} index={0} />);
    expect(screen.getByText('a.txt')).toBeInTheDocument();
    expect(screen.getByText('c.png')).toBeInTheDocument();
  });

  it('marks the open item as current', async () => {
    await renderStrip(<ItemStrip items={items} index={1} />);
    const current = screen.getByRole('button', {name: /b\.png/});
    expect(current).toHaveAttribute('aria-current', 'true');
  });

  it('reports the clicked index', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    await renderStrip(<ItemStrip items={items} index={0} onSelect={onSelect} />);
    await user.click(screen.getByRole('button', {name: /c\.png/}));
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it('draws a thumbnail only when the image has a direct url', async () => {
    await renderStrip(<ItemStrip items={items} index={0} />);
    await waitFor(() => {
      const img = document.querySelector('img[src="https://s3/b"]');
      expect(img).not.toBeNull();
    });
    // 직행 주소가 없는 이미지는 아이콘으로 남는다 — 목록을 여는 것만으로
    // 파일을 내려받으면 안 된다.
    expect(document.querySelectorAll('img')).toHaveLength(1);
  });

  it('never asks a non-image for a preview url', () => {
    const text = items[0];
    render(<ItemStrip items={[text]} index={0} />);
    expect(text.previewUrl).not.toHaveBeenCalled();
  });
});
