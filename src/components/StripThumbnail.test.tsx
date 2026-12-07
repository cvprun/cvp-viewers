import {render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {makeFakeSource} from '@/test/fake-source';
import StripThumbnail from '@/components/StripThumbnail';

describe('StripThumbnail', () => {
  it('draws the image when a direct url is available', async () => {
    const source = makeFakeSource({
      name: 'a.png',
      declaredMime: 'image/png',
      previewUrl: 'https://s3/a',
    });
    render(<StripThumbnail source={source} fallback={<span>icon</span>} />);
    const img = await waitFor(() => screen.getByRole('presentation', {hidden: true}));
    expect(img).toHaveAttribute('src', 'https://s3/a');
  });

  it('keeps the fallback when the image has no direct url', async () => {
    const source = makeFakeSource({name: 'a.png', declaredMime: 'image/png'});
    render(<StripThumbnail source={source} fallback={<span>icon</span>} />);
    await waitFor(() => expect(source.previewUrl).toHaveBeenCalled());
    expect(screen.getByText('icon')).toBeInTheDocument();
  });

  it('never asks a non-image for a url', () => {
    const source = makeFakeSource({name: 'a.txt', declaredMime: 'text/plain'});
    render(<StripThumbnail source={source} fallback={<span>icon</span>} />);
    expect(source.previewUrl).not.toHaveBeenCalled();
    expect(screen.getByText('icon')).toBeInTheDocument();
  });
});
