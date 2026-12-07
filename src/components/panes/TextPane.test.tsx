import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

// CodeMirror 는 jsdom 에서 무겁고 측정 API 를 요구한다 — 이 테스트가 보는 것은
// 어떤 텍스트를 어떤 언어로 넘겼는가다.
vi.mock('@uiw/react-codemirror', () => ({
  default: ({value}: {value: string}) => <pre data-testid="editor">{value}</pre>,
}));

import {makeFakeSource} from '@/test/fake-source';
import TextPane, {TEXT_INITIAL_BYTES} from '@/components/panes/TextPane';
import {fileTypeContext} from '@/lib/viewers/registry';

function renderPane(text: string, name = 'notes.txt') {
  const source = makeFakeSource({name, text});
  render(<TextPane source={source} ctx={fileTypeContext(name, 'text/plain')} />);
  return source;
}

describe('TextPane', () => {
  it('renders the decoded text', async () => {
    renderPane('hello\nworld');
    expect(await screen.findByTestId('editor')).toHaveTextContent('hello');
  });

  it('reads only the opening window of a large file', async () => {
    const source = renderPane('x'.repeat(TEXT_INITIAL_BYTES + 100));
    await screen.findByTestId('editor');
    expect(source.reads).toEqual([{offset: 0, length: TEXT_INITIAL_BYTES}]);
  });

  it('offers to read more only when something was left out', async () => {
    renderPane('short');
    await screen.findByTestId('editor');
    expect(screen.queryByText('fileBrowser.readMore')).not.toBeInTheDocument();
  });

  it('widens the window when asked to read more', async () => {
    const user = userEvent.setup();
    const source = renderPane('y'.repeat(TEXT_INITIAL_BYTES + 100));
    await screen.findByText('fileBrowser.readMore');

    await user.click(screen.getByText('fileBrowser.readMore'));
    await waitFor(() => expect(source.reads.length).toBeGreaterThan(1));
  });

  it('reports the detected language in its toolbar', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    render(
      <TextPane
        source={makeFakeSource({name: 'app.py', text: 'print(1)'})}
        ctx={fileTypeContext('app.py', 'text/plain')}
        toolbarSlot={{container, setPresent: vi.fn()}}
      />
    );
    await waitFor(() => expect(container.textContent).toContain('python'));
  });
});
