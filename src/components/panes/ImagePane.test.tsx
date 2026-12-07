import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import ImagePane from '@/components/panes/ImagePane';
import {fileTypeContext} from '@/lib/viewers/registry';

describe('ImagePane', () => {
  it('passes the resolved url straight to the image viewer', () => {
    render(
      <ImagePane
        source={makeFakeSource({name: 'photo.png'})}
        ctx={fileTypeContext('photo.png', 'image/png')}
        objectUrl="blob:photo"
      />
    );
    expect(screen.getByAltText('photo.png')).toHaveAttribute('src', 'blob:photo');
  });
});
