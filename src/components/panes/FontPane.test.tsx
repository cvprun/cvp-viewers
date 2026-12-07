import {render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import FontPane from '@/components/panes/FontPane';
import {fileTypeContext} from '@/lib/viewers/registry';

const added: unknown[] = [];
const deleted: unknown[] = [];

class FakeFontFace {
  constructor(
    public family: string,
    public source: unknown
  ) {}
  load() {
    return FakeFontFace.shouldFail
      ? Promise.reject(new Error('bad font'))
      : Promise.resolve(this);
  }
  static shouldFail = false;
}

beforeEach(() => {
  added.length = 0;
  deleted.length = 0;
  FakeFontFace.shouldFail = false;
  vi.stubGlobal('FontFace', FakeFontFace);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      add: (face: unknown) => added.push(face),
      delete: (face: unknown) => deleted.push(face),
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPane() {
  const container = document.createElement('div');
  document.body.append(container);
  const result = render(
    <FontPane
      source={makeFakeSource({name: 'Inter.woff2', declaredMime: 'font/woff2'})}
      ctx={fileTypeContext('Inter.woff2', 'font/woff2')}
      data={new ArrayBuffer(64)}
      toolbarSlot={{container, setPresent: vi.fn()}}
    />
  );
  return {...result, container};
}

describe('FontPane', () => {
  it('registers the file as a real web font and draws a sample', async () => {
    renderPane();
    await waitFor(() => expect(added).toHaveLength(1));
    expect(await screen.findAllByText('fileBrowser.font.sample')).not.toHaveLength(0);
  });

  it('removes the face when it unmounts so names never collide', async () => {
    const {unmount} = renderPane();
    await waitFor(() => expect(added).toHaveLength(1));
    unmount();
    expect(deleted).toHaveLength(1);
  });

  it('offers a size control in the shell toolbar', async () => {
    const {container} = renderPane();
    await waitFor(() =>
      expect(container.textContent).toContain('fileBrowser.font.size')
    );
  });

  it('says so when the font cannot be loaded', async () => {
    FakeFontFace.shouldFail = true;
    renderPane();
    expect(await screen.findByText('fileBrowser.font.loadError')).toBeInTheDocument();
  });
});
