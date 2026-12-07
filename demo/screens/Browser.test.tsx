import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import App from '~/App';
import {addFiles, createStore, EMPTY_STATE} from '~/store/tree';
import {makeZip} from '~/test/zip';

function storeWith(files: Record<string, BlobPart>) {
  const store = createStore(EMPTY_STATE);
  store.setState(
    s =>
      addFiles(
        s,
        Object.entries(files).map(([path, part]) => ({
          path,
          file: new File([part], path.slice(path.lastIndexOf('/') + 1)),
        }))
      ).state
  );
  return store;
}

const list = () => screen.getByTestId('file-list');
const names = () =>
  within(list())
    .getAllByRole('button')
    .map(button => button.textContent);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Browser', () => {
  it('loads a sample set into its folder', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve(new Response(new Blob([`bytes of ${url}`])))
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<App store={createStore(EMPTY_STATE)} />);
    await user.click(screen.getByRole('button', {name: /Righteous/}));
    expect(await screen.findByRole('button', {name: 'righteous'})).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/samples/righteous/OFL.txt');
    await user.click(screen.getByRole('button', {name: 'righteous'}));
    expect(names()).toEqual(['OFL.txt', 'Righteous-Regular.ttf']);
  });

  it('tells when a sample cannot be loaded', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', {status: 404})));
    render(<App store={createStore(EMPTY_STATE)} />);
    await user.click(screen.getByRole('button', {name: /glTF Avocado/}));
    expect(
      await screen.findByText('glTF Avocado 견본을 열지 못했습니다.')
    ).toBeInTheDocument();
  });

  it('adds picked files and lists them, folders first', async () => {
    const user = userEvent.setup();
    const store = createStore(EMPTY_STATE);
    render(<App store={store} />);
    const sub = new File(['x'], 'c.txt');
    Object.defineProperty(sub, 'webkitRelativePath', {value: 'pics/c.txt'});
    await user.upload(screen.getByTestId('file-input'), [
      new File(['b'], 'b.txt'),
      new File(['a'], 'a.txt'),
      sub,
    ]);
    expect(names()).toEqual(['pics', 'a.txt', 'b.txt']);
    expect(screen.getByRole('button', {name: '모두 지우기'})).toBeInTheDocument();
  });

  it('walks into a folder and back up', async () => {
    const user = userEvent.setup();
    render(<App store={storeWith({'top.txt': 't', 'pics/2024/p.txt': 'p'})} />);
    await user.click(screen.getByRole('button', {name: 'pics'}));
    expect(names()).toEqual(['2024']);
    await user.click(screen.getByRole('button', {name: '2024'}));
    expect(names()).toEqual(['p.txt']);
    expect(screen.getByRole('button', {name: '2024'})).toHaveAttribute(
      'aria-current',
      'location'
    );
    await user.click(screen.getByRole('button', {name: '위로'}));
    expect(names()).toEqual(['2024']);
    await user.click(screen.getByRole('button', {name: '놓은 파일'}));
    expect(names()).toEqual(['pics', 'top.txt']);
  });

  it('enters a zip like a folder', async () => {
    const user = userEvent.setup();
    const zip = makeZip({'inner/deep.txt': 'd', 'readme.txt': 'r'});
    render(<App store={storeWith({'pack.zip': zip})} />);
    expect(within(list()).getByText('아카이브')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'pack.zip'}));
    expect(await within(list()).findByText('readme.txt')).toBeInTheDocument();
    expect(names()).toEqual(['inner', 'readme.txt']);
    await user.click(screen.getByRole('button', {name: 'inner'}));
    expect(names()).toEqual(['deep.txt']);
    await user.click(screen.getByRole('button', {name: '위로'}));
    await user.click(screen.getByRole('button', {name: '위로'}));
    expect(names()).toEqual(['pack.zip']);
  });

  it('explains an unreadable archive', async () => {
    const user = userEvent.setup();
    render(<App store={storeWith({'broken.zip': 'not a zip'})} />);
    await user.click(screen.getByRole('button', {name: 'broken.zip'}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '아카이브를 읽을 수 없습니다'
    );
  });

  it('opens a .cvp.json with the viewer the demo adds', async () => {
    const user = userEvent.setup();
    const manifest = JSON.stringify({
      classes: [{name: 'occupied', color: '#F97316'}],
      samples: [{name: 'a.parquet'}],
      annotations: [{class_name: 'occupied', geometry_type: 'time_range'}],
    });
    render(<App store={storeWith({'set.cvp.json': manifest})} />);
    await user.click(screen.getByRole('button', {name: 'set.cvp.json'}));
    const pane = await screen.findByTestId('cvp-json-pane', {}, {timeout: 10_000});
    expect(
      within(pane).getByRole('heading', {name: 'CVP 매니페스트'})
    ).toBeInTheDocument();
    expect(within(pane).getByText('occupied')).toBeInTheDocument();
  });

  it('shows the viewer strings from the library bundle', async () => {
    const user = userEvent.setup();
    render(<App store={storeWith({'blob.bin': new Uint8Array([0, 1, 2, 0xff])})} />);
    await user.click(screen.getByRole('button', {name: 'blob.bin'}));
    expect(
      await screen.findByRole('button', {name: /헥스 뷰어 · 보기/}, {timeout: 10_000})
    ).toBeInTheDocument();
  });

  it('clears everything after confirming', async () => {
    const user = userEvent.setup();
    render(<App store={storeWith({'a.txt': 'a'})} />);
    await user.click(screen.getByRole('button', {name: '모두 지우기'}));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {name: '모두 지우기'})
    );
    expect(screen.getByText(/끌어다 놓으면/)).toBeInTheDocument();
  });
});
