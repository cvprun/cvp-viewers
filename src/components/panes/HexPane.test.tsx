import {render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import {stubVirtualLayout} from '@/test/virtual-layout';
import HexPane from '@/components/panes/HexPane';
import {fileTypeContext} from '@/lib/viewers/registry';

beforeEach(() => {
  stubVirtualLayout();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPane(bytes: Uint8Array, name = 'blob.bin') {
  const source = makeFakeSource({name, bytes});
  render(
    <HexPane source={source} ctx={fileTypeContext(name, 'application/octet-stream')} />
  );
  return source;
}

describe('HexPane', () => {
  it('renders offsets, hex bytes and the ascii column', async () => {
    renderPane(new TextEncoder().encode('Hello hex viewer'));
    // "Hello hex viewer" 는 16바이트 — 정확히 한 줄이다.
    expect(await screen.findByText('00000000')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/48 65 6C 6C 6F/)).toBeInTheDocument());
    expect(screen.getByText('Hello hex viewer')).toBeInTheDocument();
  });

  it('replaces unprintable bytes with a dot', async () => {
    renderPane(new Uint8Array([0x00, 0x01, 0x41, 0xff]));
    await waitFor(() => expect(screen.getByText('..A.')).toBeInTheDocument());
  });

  it('reads only the visible window, not the whole file', async () => {
    // 1MiB 짜리 파일이라도 첫 화면에 필요한 만큼만 읽는다.
    const source = renderPane(new Uint8Array(1024 * 1024));
    await waitFor(() => expect(source.reads.length).toBeGreaterThan(0));
    const total = source.reads.reduce((sum, r) => sum + (r.length ?? 0), 0);
    expect(total).toBeLessThan(1024 * 1024);
  });

  it('says so when the file is empty', () => {
    renderPane(new Uint8Array(0));
    expect(screen.getByText('fileBrowser.emptyFile')).toBeInTheDocument();
  });

  it('surfaces read failures', async () => {
    const source = makeFakeSource({
      name: 'x.bin',
      bytes: new Uint8Array(32),
      failWith: 'boom',
    });
    render(
      <HexPane
        source={source}
        ctx={fileTypeContext('x.bin', 'application/octet-stream')}
      />
    );
    expect(await screen.findByText('boom')).toBeInTheDocument();
  });
});
