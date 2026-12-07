import {render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import {stubVirtualLayout} from '@/test/virtual-layout';
import CsvPane from '@/components/panes/CsvPane';
import {fileTypeContext} from '@/lib/viewers/registry';

beforeEach(() => {
  stubVirtualLayout();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPane(text: string, name = 'rows.csv') {
  const source = makeFakeSource({name, text});
  render(<CsvPane source={source} ctx={fileTypeContext(name, 'text/csv')} />);
  return source;
}

describe('CsvPane', () => {
  it('renders the first row as the table header', async () => {
    renderPane('name,age\nkim,30\npark,40');
    expect(await screen.findByRole('columnheader', {name: 'name'})).toBeInTheDocument();
    expect(screen.getByText('kim')).toBeInTheDocument();
  });

  it('splits semicolon files the way a person would read them', async () => {
    renderPane('name;age\nkim;30');
    expect(await screen.findByRole('columnheader', {name: 'age'})).toBeInTheDocument();
  });

  it('splits tsv on tabs', async () => {
    renderPane('name\tage\nkim\t30', 'rows.tsv');
    expect(await screen.findByRole('columnheader', {name: 'age'})).toBeInTheDocument();
  });

  it('makes room for every row, not just the first five hundred', async () => {
    const rows = ['name'];
    for (let i = 0; i < 2000; i += 1) {
      rows.push(`row-${i}`);
    }
    renderPane(rows.join('\n'));
    await screen.findByRole('columnheader', {name: 'name'});

    // 가상 스크롤이라 그려지는 것은 화면에 들어가는 몇 줄뿐이지만, 스크롤
    // 영역의 높이는 2000행 전부를 담는다 — 구 구현의 500행 상한이 없다.
    const body = document.querySelector('tbody');
    await waitFor(() =>
      expect(parseInt(body?.style.height ?? '0', 10)).toBeGreaterThan(500 * 30)
    );
  });

  it('shows the raw text when there is no table to draw', async () => {
    renderPane('');
    await waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument());
  });
});
