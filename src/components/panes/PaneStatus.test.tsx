import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import PaneStatus from '@/components/panes/PaneStatus';

describe('PaneStatus', () => {
  it('shows the loading label while reading', () => {
    render(<PaneStatus loading />);
    expect(screen.getByText('filePreview.downloading')).toBeInTheDocument();
  });

  it('says nothing about downloading when it is not reading', () => {
    const {container} = render(<PaneStatus />);
    expect(screen.queryByText('filePreview.downloading')).not.toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });

  it('shows the error instead of the loading label', () => {
    render(<PaneStatus error="boom" />);
    expect(screen.getByText('boom')).toBeInTheDocument();
    expect(screen.queryByText('filePreview.downloading')).not.toBeInTheDocument();
  });
});
