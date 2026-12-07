import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

const h = vi.hoisted(() => ({
  getDocument: vi.fn(),
  workerOptions: {workerSrc: ''},
  destroy: vi.fn(),
  numPages: 3,
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: h.workerOptions,
  getDocument: h.getDocument,
}));

import {makeFakeSource} from '@/test/fake-source';
import PdfPane from '@/components/panes/PdfPane';
import {fileTypeContext} from '@/lib/viewers/registry';

function fakeDocument() {
  return {
    numPages: h.numPages,
    getPage: vi.fn(async () => ({
      getViewport: () => ({width: 600, height: 800}),
      render: () => ({promise: Promise.resolve(), cancel: vi.fn()}),
    })),
  };
}

function renderPane(url: string | undefined = 'https://s3/doc.pdf') {
  const container = document.createElement('div');
  document.body.append(container);
  render(
    <PdfPane
      source={makeFakeSource({name: 'doc.pdf', declaredMime: 'application/pdf'})}
      ctx={fileTypeContext('doc.pdf', 'application/pdf')}
      objectUrl={url}
      toolbarSlot={{container, setPresent: vi.fn()}}
    />
  );
  return container;
}

beforeEach(() => {
  h.getDocument.mockReset();
  h.destroy.mockReset();
  h.numPages = 3;
  h.getDocument.mockImplementation(() => ({
    promise: Promise.resolve(fakeDocument()),
    destroy: h.destroy,
  }));
});

describe('PdfPane', () => {
  it('opens the document by url instead of downloading the bytes', async () => {
    renderPane();
    await waitFor(() => expect(h.getDocument).toHaveBeenCalled());
    expect(h.getDocument.mock.calls[0][0]).toMatchObject({
      url: 'https://s3/doc.pdf',
      // 문서를 열자마자 전체를 끌어오지 않는다 — 이 뷰어의 존재 이유다.
      disableAutoFetch: true,
    });
  });

  it('asks for range chunks that match the source layer', async () => {
    renderPane();
    await waitFor(() => expect(h.getDocument).toHaveBeenCalled());
    expect(h.getDocument.mock.calls[0][0].rangeChunkSize).toBe(256 * 1024);
  });

  it('points the worker at a bundled file, never a cdn', async () => {
    renderPane();
    await waitFor(() => expect(h.workerOptions.workerSrc).not.toBe(''));
    expect(h.workerOptions.workerSrc).not.toMatch(/^https?:\/\/(?!localhost)/);
  });

  it('shows the page count in the toolbar', async () => {
    const container = renderPane();
    await waitFor(() => expect(container.textContent).toContain('/ 3'));
  });

  it('moves between pages from the toolbar', async () => {
    const user = userEvent.setup();
    const container = renderPane();
    await waitFor(() => expect(container.textContent).toContain('/ 3'));

    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('1');
    await user.click(screen.getByText('fileBrowser.pdf.nextPage'));
    await waitFor(() => expect(input.value).toBe('2'));
  });

  it('does not walk past the last page', async () => {
    const user = userEvent.setup();
    h.numPages = 1;
    const container = renderPane();
    await waitFor(() => expect(container.textContent).toContain('/ 1'));

    const input = container.querySelector('input') as HTMLInputElement;
    await user.click(screen.getByText('fileBrowser.pdf.nextPage'));
    expect(input.value).toBe('1');
  });

  it('tears the loading task down when it unmounts', async () => {
    const {unmount} = render(
      <PdfPane
        source={makeFakeSource({name: 'doc.pdf'})}
        ctx={fileTypeContext('doc.pdf', 'application/pdf')}
        objectUrl="https://s3/doc.pdf"
      />
    );
    await waitFor(() => expect(h.getDocument).toHaveBeenCalled());
    unmount();
    await waitFor(() => expect(h.destroy).toHaveBeenCalled());
  });

  it('surfaces a failure to open', async () => {
    h.getDocument.mockImplementation(() => ({
      promise: Promise.reject(new Error('corrupt pdf')),
      destroy: h.destroy,
    }));
    renderPane();
    expect(await screen.findByText('corrupt pdf')).toBeInTheDocument();
  });
});
