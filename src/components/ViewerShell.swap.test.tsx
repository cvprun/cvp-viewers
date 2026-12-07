import {render, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

// 텍스트 pane 의 모듈이 늦게 도착하는 상황을 흉내 낸다. 실제 모듈은 CodeMirror 를
// 끌고 와 jsdom 에서 무겁고, 여기서 보려는 것은 셸이 언제 이전 pane 을 버리느냐다.
const slowText = vi.hoisted(() => {
  let release: (() => void) | null = null;
  return {
    gate: new Promise<void>(resolve => {
      release = resolve;
    }),
    release: () => release?.(),
  };
});

vi.mock('@/components/viewer-components', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/components/viewer-components')>();
  const SlowTextPane = () => <pre>slow text pane</pre>;
  let loaded = false;
  return {
    ...actual,
    preloadViewer: (id: string) =>
      id === 'text'
        ? slowText.gate.then(() => {
            loaded = true;
          })
        : actual.preloadViewer(id as never),
    viewerComponent: (id: string) =>
      id === 'text' && loaded ? SlowTextPane : actual.viewerComponent(id as never),
  };
});

import {makeFakeSource} from '@/test/fake-source';
import ViewerShell from '@/components/ViewerShell';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ViewerShell pane swap', () => {
  it('drops the previous pane before the next viewer module arrives', async () => {
    const image = makeFakeSource({name: 'photo.png', objectUrl: 'blob:photo'});
    const text = makeFakeSource({name: 'notes.txt', text: 'hello'});
    const items = [image, text];

    const {rerender} = render(
      <ViewerShell
        open
        source={image}
        items={items}
        index={0}
        onIndexChange={() => {}}
      />
    );
    expect(await screen.findByAltText('photo.png')).toBeInTheDocument();

    rerender(
      <ViewerShell
        open
        source={text}
        items={items}
        index={1}
        onIndexChange={() => {}}
      />
    );

    // 다음 pane 의 모듈이 아직 없어도 이전 pane 은 같은 렌더에서 사라진다.
    // 숨겨 둔 채 붙들면 그 안의 `<video>` 가 소리를 계속 낸다.
    expect(screen.queryByAltText('photo.png')).not.toBeInTheDocument();
    expect(screen.getByText('filePreview.downloading')).toBeInTheDocument();

    slowText.release();
    expect(await screen.findByText('slow text pane')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('filePreview.downloading')).not.toBeInTheDocument()
    );
  });
});
