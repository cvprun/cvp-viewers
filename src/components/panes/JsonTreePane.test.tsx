import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

import {makeFakeSource} from '@/test/fake-source';
import JsonTreePane from '@/components/panes/JsonTreePane';
import {fileTypeContext} from '@/lib/viewers/registry';

function renderPane(text: string) {
  const container = document.createElement('div');
  document.body.append(container);
  render(
    <JsonTreePane
      source={makeFakeSource({name: 'a.json', text})}
      ctx={fileTypeContext('a.json', 'application/json')}
      toolbarSlot={{container, setPresent: vi.fn()}}
    />
  );
  return container;
}

describe('JsonTreePane', () => {
  it('renders object keys and values as a tree', async () => {
    renderPane('{"name":"cvp","count":3}');
    expect(await screen.findByText('name:')).toBeInTheDocument();
    expect(screen.getByText('"cvp"')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('collapses and expands a branch', async () => {
    const user = userEvent.setup();
    renderPane('{"nested":{"deep":1}}');
    const branch = await screen.findByRole('button', {name: /nested/});
    expect(branch).toHaveAttribute('aria-expanded', 'true');

    await user.click(branch);
    expect(branch).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('deep:')).not.toBeInTheDocument();
  });

  it('summarises arrays and objects by size', async () => {
    renderPane('{"list":[1,2,3]}');
    expect(await screen.findByText('[3]')).toBeInTheDocument();
  });

  it('pages through a very large array instead of drawing it all', async () => {
    const list = Array.from({length: 250}, (_, i) => i);
    renderPane(JSON.stringify({list}));
    await screen.findByText('[250]');
    // 100개씩 끊어 보여 주므로 남은 개수 안내가 있다.
    expect(screen.getByText(/150/)).toBeInTheDocument();
  });

  it('falls back to the raw text when parsing fails', async () => {
    renderPane('{"a": 1,');
    expect(await screen.findByText('{"a": 1,')).toBeInTheDocument();
  });
});
