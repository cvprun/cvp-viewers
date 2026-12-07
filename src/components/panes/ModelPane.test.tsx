import {render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

vi.mock('@/components/ModelViewer', () => ({
  default: () => <div data-testid="model-canvas" />,
}));

import {makeFakeSource} from '@/test/fake-source';
import ModelPane from '@/components/panes/ModelPane';
import {fileTypeContext} from '@/lib/viewers/registry';

function renderPane() {
  const container = document.createElement('div');
  document.body.append(container);
  const setPresent = vi.fn();
  const result = render(
    <ModelPane
      source={makeFakeSource({name: 'part.stl'})}
      ctx={fileTypeContext('part.stl', 'application/octet-stream')}
      data={new ArrayBuffer(8)}
      toolbarSlot={{container, setPresent}}
    />
  );
  return {...result, container, setPresent};
}

describe('ModelPane', () => {
  it('draws its toolbar into the slot the shell provided', async () => {
    const {container, setPresent} = renderPane();
    await waitFor(() => expect(setPresent).toHaveBeenCalledWith(true));
    expect(container.textContent).toContain('modelViewer.wireframe');
  });

  it('tells the shell the toolbar is gone when it unmounts', async () => {
    const {setPresent, unmount} = renderPane();
    await waitFor(() => expect(setPresent).toHaveBeenCalledWith(true));
    unmount();
    expect(setPresent).toHaveBeenLastCalledWith(false);
  });

  it('still renders the canvas', () => {
    renderPane();
    expect(screen.getByTestId('model-canvas')).toBeInTheDocument();
  });
});
