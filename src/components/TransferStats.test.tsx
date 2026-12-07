import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import TransferStats from '@/components/TransferStats';
import type {FileSource} from '@/lib/file-source';

function withStats(stats: FileSource['stats']): FileSource {
  return {...makeFakeSource({name: 'a.bin'}), stats};
}

describe('TransferStats', () => {
  it('shows what the source actually fetched', () => {
    render(
      <TransferStats
        source={withStats({requests: 3, fetchedBytes: 1024, hits: 5, misses: 3})}
      />
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/1(\.0)? KB/)).toBeInTheDocument();
    expect(screen.getByText('5 / 8')).toBeInTheDocument();
  });

  it('draws nothing for a source that does not count', () => {
    const {container} = render(<TransferStats source={makeFakeSource()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing without a source', () => {
    const {container} = render(<TransferStats source={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
