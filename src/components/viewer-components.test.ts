import type {ComponentType} from 'react';
import {describe, expect, it, vi} from 'vitest';

import type {ViewerExtension, ViewerPaneProps} from '@/components/types';
import {
  hasViewerComponent,
  preloadViewer,
  viewerComponent,
} from '@/components/viewer-components';

const Pane: ComponentType<ViewerPaneProps> = () => null;

function extension(id: string, load = vi.fn(() => Promise.resolve({default: Pane}))) {
  const ext: ViewerExtension = {
    def: {id, input: 'range', labelKey: '', score: () => 1},
    label: id,
    load,
  };
  return {ext, load};
}

describe('viewer components', () => {
  it('knows the built-in panes and not the archive', () => {
    expect(hasViewerComponent('text')).toBe(true);
    expect(hasViewerComponent('hex')).toBe(true);
    expect(hasViewerComponent('archive')).toBe(false);
    expect(hasViewerComponent('no-such-viewer')).toBe(false);
  });

  it('finds a pane the host added', () => {
    const {ext} = extension('cvp-scene');
    expect(hasViewerComponent('cvp-scene')).toBe(false);
    expect(hasViewerComponent('cvp-scene', [ext])).toBe(true);
  });

  it('hands back the loaded pane after preloading, loading it once', async () => {
    const {ext, load} = extension('cvp-once');
    await Promise.all([
      preloadViewer('cvp-once', [ext]),
      preloadViewer('cvp-once', [ext]),
    ]);
    await preloadViewer('cvp-once', [ext]);

    expect(load).toHaveBeenCalledTimes(1);
    expect(viewerComponent('cvp-once', [ext])).toBe(Pane);
  });

  it('prefers the host pane over the built-in one with the same id', async () => {
    const {ext} = extension('text');
    await preloadViewer('text', [ext]);
    expect(viewerComponent('text', [ext])).toBe(Pane);
    expect(viewerComponent('text')).not.toBe(Pane);
  });

  it('resolves an unknown id without loading anything', async () => {
    await expect(preloadViewer('no-such-viewer')).resolves.toBeUndefined();
    expect(viewerComponent('no-such-viewer')).toBeUndefined();
  });
});
