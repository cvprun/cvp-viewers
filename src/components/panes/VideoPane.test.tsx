import {render} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import VideoPane from '@/components/panes/VideoPane';
import {fileTypeContext} from '@/lib/viewers/registry';

describe('VideoPane', () => {
  it('hands the resolved url to the player', () => {
    const {container} = render(
      <VideoPane
        source={makeFakeSource({name: 'clip.mp4'})}
        ctx={fileTypeContext('clip.mp4', 'video/mp4')}
        objectUrl="blob:clip"
      />
    );
    const video = container.querySelector('video');
    expect(video).toHaveAttribute('src', 'blob:clip');
  });
});
