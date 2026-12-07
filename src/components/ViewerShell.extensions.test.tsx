import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Sparkles} from 'lucide-react';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

vi.mock('@/hooks/useIsDarkTheme', () => ({
  useIsDarkTheme: () => false,
}));

vi.mock('@uiw/react-codemirror', () => ({
  default: ({value}: {value: string}) => <pre>{value}</pre>,
}));

import {makeFakeSource} from '@/test/fake-source';
import type {ViewerExtension, ViewerPaneProps} from '@/components/types';
import ViewerShell from '@/components/ViewerShell';
import {SCORE_EXT, SCORE_SNIFF} from '@/lib/viewers/registry';
import type {FileTypeContext} from '@/lib/viewers/registry';

afterEach(() => {
  vi.restoreAllMocks();
});

/** 받은 소스의 이름을 그리는 pane. 셸이 무엇을 넘겼는지 본다. */
function NamePane({source}: ViewerPaneProps) {
  return <p>extension pane: {source.name}</p>;
}

function extension(
  id: string,
  exts: readonly string[],
  overrides: Partial<ViewerExtension> = {},
  score = SCORE_EXT
): ViewerExtension {
  return {
    def: {
      id,
      input: 'range',
      labelKey: '',
      score: (ctx: FileTypeContext) => (exts.includes(ctx.ext) ? score : 0),
    },
    label: `${id} viewer`,
    load: () => Promise.resolve({default: NamePane}),
    ...overrides,
  };
}

describe('ViewerShell extra viewers', () => {
  it('opens a format no built-in viewer understands', async () => {
    render(
      <ViewerShell
        open
        source={makeFakeSource({name: 'scene.cvp', text: '{}'})}
        extraViewers={[extension('cvp-scene', ['cvp'])]}
      />
    );

    expect(await screen.findByText('extension pane: scene.cvp')).toBeInTheDocument();
    expect(screen.queryByText('filePreview.noPreview')).not.toBeInTheDocument();
  });

  it('shows the extension label and icon in the viewer menu', async () => {
    const user = userEvent.setup();
    render(
      <ViewerShell
        open
        source={makeFakeSource({name: 'notes.txt', text: 'hello'})}
        extraViewers={[
          extension(
            'outline',
            ['txt'],
            {label: 'Outline', icon: Sparkles},
            SCORE_SNIFF
          ),
        ]}
      />
    );

    // 점수가 낮으므로 텍스트 뷰어가 먼저 열린다.
    expect(await screen.findByText('hello')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /filePreview.kindText/}));

    const item = await screen.findByRole('menuitem', {name: 'Outline'});
    expect(item.querySelector('svg.lucide-sparkles')).not.toBeNull();
    await user.click(item);

    expect(await screen.findByText('extension pane: notes.txt')).toBeInTheDocument();
  });

  it('replaces the built-in viewer that has the same id', async () => {
    const user = userEvent.setup();
    render(
      <ViewerShell
        open
        source={makeFakeSource({name: 'notes.txt', text: 'hello'})}
        extraViewers={[extension('text', ['txt'], {label: 'My text'})]}
      />
    );

    expect(await screen.findByText('extension pane: notes.txt')).toBeInTheDocument();
    expect(screen.queryByText('hello')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: /My text/}));
    // 같은 id 는 한 번만 나온다 — 내장 텍스트 뷰어가 따로 남지 않는다.
    expect(await screen.findAllByRole('menuitem', {name: 'My text'})).toHaveLength(1);
    expect(
      screen.queryByRole('menuitem', {name: /filePreview.kindText/})
    ).not.toBeInTheDocument();
  });

  it('falls back to the generic icon when the extension gives none', async () => {
    const user = userEvent.setup();
    render(
      <ViewerShell
        open
        source={makeFakeSource({name: 'notes.txt', text: 'hello'})}
        extraViewers={[extension('plain', ['txt'], {}, SCORE_SNIFF)]}
      />
    );

    await screen.findByText('hello');
    await user.click(screen.getByRole('button', {name: /filePreview.kindText/}));
    const item = await screen.findByRole('menuitem', {name: 'plain viewer'});
    expect(item.querySelector('svg.lucide-file')).not.toBeNull();
  });
});
