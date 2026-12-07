import {render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

// three.js 캔버스는 jsdom 에서 실행하지 않는다 — 이 테스트가 보는 것은 도구 모음이다.
vi.mock('@/components/PointCloudViewer', () => ({
  default: () => <div data-testid="point-cloud-canvas" />,
}));

import {makeFakeSource} from '@/test/fake-source';
import PointCloudPane from '@/components/panes/PointCloudPane';
import {fileTypeContext} from '@/lib/viewers/registry';

function renderPane() {
  const container = document.createElement('div');
  document.body.append(container);
  const setPresent = vi.fn();
  const result = render(
    <PointCloudPane
      source={makeFakeSource({name: 'cloud.ply'})}
      ctx={fileTypeContext('cloud.ply', 'application/octet-stream')}
      data={new ArrayBuffer(8)}
      toolbarSlot={{container, setPresent}}
    />
  );
  return {...result, container, setPresent};
}

describe('PointCloudPane', () => {
  it('draws its toolbar into the slot the shell provided', async () => {
    const {container, setPresent} = renderPane();
    await waitFor(() => expect(setPresent).toHaveBeenCalledWith(true));
    expect(container.textContent).toContain('pointCloudViewer.original');
  });

  it('tells the shell the toolbar is gone when it unmounts', async () => {
    const {setPresent, unmount} = renderPane();
    await waitFor(() => expect(setPresent).toHaveBeenCalledWith(true));
    unmount();
    expect(setPresent).toHaveBeenLastCalledWith(false);
  });

  it('still renders the canvas', () => {
    renderPane();
    expect(screen.getByTestId('point-cloud-canvas')).toBeInTheDocument();
  });
});
