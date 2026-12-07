import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {makeFakeSource} from '@/test/fake-source';
import AudioPane from '@/components/panes/AudioPane';
import {fileTypeContext} from '@/lib/viewers/registry';

describe('AudioPane', () => {
  it('renders a labelled audio element pointing at the resolved url', () => {
    render(
      <AudioPane
        source={makeFakeSource({name: 'song.mp3'})}
        ctx={fileTypeContext('song.mp3', 'audio/mpeg')}
        objectUrl="blob:song"
      />
    );
    const audio = screen.getByLabelText('song.mp3');
    expect(audio).toHaveAttribute('src', 'blob:song');
  });
});
