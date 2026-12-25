import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

// 텍스트 뷰어가 편집기 테마를 묻는다. 여기서는 밝은 테마로 고정한다.
vi.mock('@/hooks/useIsDarkTheme', () => ({
  useIsDarkTheme: () => false,
}));

// CodeMirror 는 jsdom 에서 측정 API 를 요구한다. 여기서 보려는 것은 셸이 어떤
// 텍스트를 어떤 뷰어에 넘겼는가다.
vi.mock('@uiw/react-codemirror', () => ({
  default: ({value}: {value: string}) => <pre>{value}</pre>,
}));

import {makeFakeSource} from '@/test/fake-source';
import {stubVirtualLayout} from '@/test/virtual-layout';
import ViewerShell from '@/components/ViewerShell';
import type {FileSource} from '@/lib/file-source';

function open(source: FileSource | null, extra: Record<string, unknown> = {}) {
  return render(<ViewerShell open source={source} {...extra} />);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ViewerShell', () => {
  it('renders nothing while closed', () => {
    const source = makeFakeSource({name: 'notes.txt', text: 'hello'});
    render(<ViewerShell open={false} source={source} />);
    expect(screen.queryByText('notes.txt')).not.toBeInTheDocument();
  });

  it('sizes the dialog from its insets so the right edge is not cut off', async () => {
    open(makeFakeSource({name: 'notes.txt', text: 'hello'}));
    await screen.findByText('hello');
    const dialog = screen.getByRole('dialog');
    // `w-full` 이 살아남으면 왼쪽 인셋 + 화면 너비가 되어 오른쪽이 화면 밖으로
    // 밀린다. 너비는 인셋이 정해야 한다.
    expect(dialog.className).not.toMatch(/(^|\s)w-full(\s|$)/);
    expect(dialog.className).toMatch(/(^|\s)inset-2(\s|$)/);
  });

  it('shows the file name and size in the header', async () => {
    open(makeFakeSource({name: 'notes.txt', text: 'hello'}));
    await screen.findByText('hello');
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    expect(screen.getByText(/5 B/)).toBeInTheDocument();
  });

  it('renders a range viewer by handing it the source', async () => {
    open(makeFakeSource({name: 'notes.txt', text: 'hello world'}));
    expect(await screen.findByText('hello world')).toBeInTheDocument();
  });

  it('renders json as a tree', async () => {
    open(makeFakeSource({name: 'a.json', text: '{"a":1}'}));
    expect(await screen.findByText('a:')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('renders csv as a table', async () => {
    // 가상 스크롤 뷰어는 컨테이너 크기를 실제로 잰다(jsdom 은 0×0 을 보고한다).
    stubVirtualLayout();
    open(makeFakeSource({name: 'rows.csv', text: 'name,age\nkim,30'}));
    expect(await screen.findByRole('columnheader', {name: 'name'})).toBeInTheDocument();
    expect(screen.getByText('kim')).toBeInTheDocument();
  });

  it('resolves a url for image viewers and hands it to the img element', async () => {
    open(makeFakeSource({name: 'photo.png', objectUrl: 'blob:photo'}));
    const img = await screen.findByAltText('photo.png');
    expect(img).toHaveAttribute('src', 'blob:photo');
  });

  it('falls back to the hex viewer for a file whose bytes are the content', async () => {
    stubVirtualLayout();
    open(makeFakeSource({name: 'firmware.bin', text: 'AB'}), {onDownload: vi.fn()});
    expect(await screen.findByText('00000000')).toBeInTheDocument();
    expect(screen.queryByText('filePreview.noPreview')).not.toBeInTheDocument();
  });

  it('sends the user to download when no viewer understands the format', async () => {
    // .xlsx 는 전용 뷰어가 없다. 헥스로 늘어놓는 것은 읽을 것도 없고 고치면
    // 파일이 깨지므로, 열지 않고 내려받기를 권한다.
    open(makeFakeSource({name: 'sheet.xlsx', text: 'PK\u0003\u0004'}), {
      onDownload: vi.fn(),
    });
    expect(await screen.findByText('filePreview.noPreview')).toBeInTheDocument();
    expect(screen.getByText('filePreview.noPreviewHint')).toBeInTheDocument();
    expect(screen.queryByText('00000000')).not.toBeInTheDocument();
  });

  it('lists every candidate viewer and switches between them', async () => {
    const user = userEvent.setup();
    open(
      makeFakeSource({name: 'icon.svg', text: '<svg></svg>', objectUrl: 'blob:svg'})
    );

    // svg 는 이미지·텍스트 두 뷰어가 가능하다. 기본은 이미지.
    expect(await screen.findByAltText('icon.svg')).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: /filePreview.kindImage/}));
    await user.click(
      await screen.findByRole('menuitem', {name: /filePreview.kindText/})
    );

    expect(await screen.findByText('<svg></svg>')).toBeInTheDocument();
  });

  it('surfaces load failures with a download escape hatch', async () => {
    open(makeFakeSource({name: 'photo.png', failWith: 'network down'}), {
      onDownload: vi.fn(),
    });
    expect(await screen.findByText('network down')).toBeInTheDocument();
  });

  it('says how much it read when the text viewer clipped the file', async () => {
    const big = 'a'.repeat(2 * 1024 * 1024 + 10);
    open(makeFakeSource({name: 'huge.log', text: big}));
    expect(await screen.findByText('fileBrowser.readMore')).toBeInTheDocument();
  });

  it('exposes download and info actions when handlers are given', async () => {
    const onDownload = vi.fn();
    const onFileInfo = vi.fn();
    const user = userEvent.setup();

    open(makeFakeSource({name: 'notes.txt', text: 'hi'}), {onDownload, onFileInfo});

    await user.click(screen.getByRole('button', {name: 'filePreview.download'}));
    expect(onDownload).toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: 'projFiles.fileInfo.action'}));
    expect(onFileInfo).toHaveBeenCalled();
  });

  it('says which mode the current viewer is in', async () => {
    open(
      makeFakeSource({name: 'icon.svg', text: '<svg></svg>', objectUrl: 'blob:svg'})
    );

    expect(
      await screen.findByRole('button', {
        name: /filePreview.kindImage · fileBrowser.mode.view/,
      })
    ).toBeInTheDocument();
  });

  it('groups the menu by mode and hides a section with nothing in it', async () => {
    const user = userEvent.setup();
    open(
      makeFakeSource({name: 'icon.svg', text: '<svg></svg>', objectUrl: 'blob:svg'})
    );

    await user.click(
      await screen.findByRole('button', {name: /filePreview.kindImage/})
    );

    expect(await screen.findByText('fileBrowser.section.view')).toBeInTheDocument();
    // 편집 뷰어가 아직 없는 파일이므로 편집 섹션은 그려지지 않는다.
    expect(screen.queryByText('fileBrowser.section.edit')).not.toBeInTheDocument();
  });

  it('honours a user default viewer over the registry ranking', async () => {
    open(makeFakeSource({name: 'icon.svg', text: '<svg/>', objectUrl: 'blob:svg'}), {
      preferences: [{matchKind: 'ext', pattern: 'svg', viewerId: 'text'}],
    });
    await waitFor(() => expect(screen.getByText('<svg/>')).toBeInTheDocument());
  });
});

describe('ViewerShell sibling navigation', () => {
  /** 형제 셋을 열고, 셸이 현재 파일의 뷰어를 적재해 그릴 때까지 기다린다. */
  async function openBrowser(startIndex = 1) {
    const texts = ['first', 'second', 'third'];
    const items = [
      makeFakeSource({name: 'a.txt', text: texts[0]}),
      makeFakeSource({name: 'b.txt', text: texts[1]}),
      makeFakeSource({name: 'c.txt', text: texts[2]}),
    ];
    const onIndexChange = vi.fn();
    render(
      <ViewerShell
        open
        source={items[startIndex]}
        items={items}
        index={startIndex}
        onIndexChange={onIndexChange}
      />
    );
    await screen.findByText(texts[startIndex]);
    return {items, onIndexChange};
  }

  it('shows the position counter', async () => {
    await openBrowser(1);
    expect(await screen.findByText('2 / 3')).toBeInTheDocument();
  });

  it('moves with the arrow keys', async () => {
    const {onIndexChange} = await openBrowser(1);
    fireEvent.keyDown(window, {key: 'ArrowRight'});
    expect(onIndexChange).toHaveBeenCalledWith(2);
    fireEvent.keyDown(window, {key: 'ArrowLeft'});
    expect(onIndexChange).toHaveBeenCalledWith(0);
  });

  it('moves with page keys, space and home/end', async () => {
    const {onIndexChange} = await openBrowser(1);
    fireEvent.keyDown(window, {key: 'PageDown'});
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(window, {key: ' '});
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(window, {key: ' ', shiftKey: true});
    expect(onIndexChange).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(window, {key: 'Home'});
    expect(onIndexChange).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(window, {key: 'End'});
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
  });

  it('ignores shortcuts while typing and when a modifier is held', async () => {
    const {onIndexChange} = await openBrowser(1);
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, {key: 'ArrowRight', bubbles: true});
    fireEvent.keyDown(window, {key: 'ArrowRight', ctrlKey: true});
    expect(onIndexChange).not.toHaveBeenCalled();
    input.remove();
  });

  it('does not step past either end', async () => {
    const first = await openBrowser(0);
    fireEvent.keyDown(window, {key: 'ArrowLeft'});
    expect(first.onIndexChange).not.toHaveBeenCalled();
  });

  it('steps with the bottom bar buttons', async () => {
    const user = userEvent.setup();
    const {onIndexChange} = await openBrowser(1);
    await user.click(screen.getByRole('button', {name: 'fileBrowser.keys.next'}));
    expect(onIndexChange).toHaveBeenCalledWith(2);
  });

  it('lets a viewer swallow the arrow key instead of moving', async () => {
    const items = [
      makeFakeSource({name: 'a.png', objectUrl: 'blob:a'}),
      makeFakeSource({name: 'b.png', objectUrl: 'blob:b'}),
    ];
    const onIndexChange = vi.fn();
    render(
      <ViewerShell
        open
        source={items[0]}
        items={items}
        index={0}
        onIndexChange={onIndexChange}
      />
    );
    // 이미지 뷰어가 붙을 때까지 기다린다.
    await screen.findByAltText('a.png');
    // 원래 크기(scale = 1)에서는 가로채지 않으므로 형제로 넘어간다.
    fireEvent.keyDown(window, {key: 'ArrowRight'});
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it('toggles the item strip with the keyboard', async () => {
    await openBrowser(1);
    expect(
      screen.queryByRole('list', {name: 'fileBrowser.items'})
    ).not.toBeInTheDocument();
    fireEvent.keyDown(window, {key: 's'});
    expect(
      await screen.findByRole('list', {name: 'fileBrowser.items'})
    ).toBeInTheDocument();
    fireEvent.keyDown(window, {key: 's'});
    expect(
      screen.queryByRole('list', {name: 'fileBrowser.items'})
    ).not.toBeInTheDocument();
  });

  it('jumps to the clicked strip entry', async () => {
    const user = userEvent.setup();
    const {onIndexChange} = await openBrowser(1);
    fireEvent.keyDown(window, {key: 's'});
    await user.click(await screen.findByRole('button', {name: /c\.txt/}));
    expect(onIndexChange).toHaveBeenCalledWith(2);
  });

  it('hides the item strip and counter for a lone file', async () => {
    const only = makeFakeSource({name: 'a.txt', text: 'x'});
    render(<ViewerShell open source={only} items={[only]} index={0} />);
    await screen.findByText('x');
    expect(screen.queryByText('1 / 1')).not.toBeInTheDocument();
  });

  it('toggles the info panel with the keyboard', async () => {
    const items = [makeFakeSource({name: 'a.txt', text: 'x'})];
    render(
      <ViewerShell
        open
        source={items[0]}
        items={items}
        index={0}
        infoPanel={<p>panel body</p>}
      />
    );
    expect(screen.queryByText('panel body')).not.toBeInTheDocument();
    fireEvent.keyDown(window, {key: 'i'});
    expect(await screen.findByText('panel body')).toBeInTheDocument();
  });

  it('keeps the chrome up however quiet it gets', async () => {
    // 뷰어 적재(약속)는 실제 시간으로 흐르게 두고, 조용한 3초만 가짜로 민다.
    vi.useFakeTimers({shouldAdvanceTime: true});
    try {
      // 무입력 3초 뒤 상·하단 바를 걷던 시절이 있었다. 걷힌 자리가 빈 띠로 남는
      // 것도 문제였지만, 읽는 동안 제목과 도구가 사라지는 것 자체가 문제였다 —
      // 글을 볼 때는 휠만 굴리지 마우스를 움직이지 않아 돌아오지도 않는다.
      const items = [
        makeFakeSource({name: 'a.png', objectUrl: 'blob:a'}),
        makeFakeSource({name: 'b.png', objectUrl: 'blob:b'}),
      ];
      render(<ViewerShell open source={items[0]} items={items} index={0} />);
      await screen.findByAltText('a.png');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3500);
      });
      const header = screen.getByTestId('viewer-shell-header');
      expect(header.className).not.toContain('opacity-0');
      expect(header.className).toContain('py-3');
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers to make the current viewer the default for this file type', async () => {
    const user = userEvent.setup();
    const onSetDefaultViewer = vi.fn();
    open(makeFakeSource({name: 'icon.svg', text: '<svg/>', objectUrl: 'blob:svg'}), {
      onSetDefaultViewer,
    });
    await screen.findByAltText('icon.svg');

    await user.click(screen.getByRole('button', {name: /filePreview.kindImage/}));
    await user.click(
      await screen.findByRole('menuitem', {name: /fileBrowser.setDefault/})
    );

    expect(onSetDefaultViewer).toHaveBeenCalledWith('ext', 'svg', 'image');
  });

  it('hides the default-viewer action when nothing can store it', async () => {
    const user = userEvent.setup();
    open(makeFakeSource({name: 'icon.svg', text: '<svg/>', objectUrl: 'blob:svg'}));
    await screen.findByAltText('icon.svg');

    await user.click(screen.getByRole('button', {name: /filePreview.kindImage/}));
    expect(
      screen.queryByRole('menuitem', {name: /fileBrowser.setDefault/})
    ).not.toBeInTheDocument();
  });
});

// 헤더의 버튼은 포커스만 받아도 툴팁을 연다. 열릴 때 포커스가 첫 버튼에 가면 뷰어가 열리자마자 툴팁이 나타나고,
// 툴팁도 층이라 첫 Escape 를 가져간다.
describe('ViewerShell focus on open', () => {
  it('focuses the dialog itself so the first Escape closes the viewer', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    open(makeFakeSource({name: 'notes.txt', text: 'hello'}), {
      onOpenChange,
      onDownload: vi.fn(),
    });
    await screen.findByText('hello');

    expect(screen.getByRole('dialog')).toHaveFocus();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

// 뷰어 메뉴는 뷰어 대화상자 위의 층이다. Radix 가 두 층을 한 목록으로 세어야 Escape 가 맨 위 층만 닫는다
// (src/dependencies.test.ts).
describe('ViewerShell layers', () => {
  it('closes only the viewer menu on the first Escape', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    open(
      makeFakeSource({name: 'icon.svg', text: '<svg></svg>', objectUrl: 'blob:svg'}),
      {
        onOpenChange,
      }
    );
    await screen.findByAltText('icon.svg');
    await user.click(screen.getByRole('button', {name: /filePreview.kindImage/}));
    await screen.findByRole('menu');

    await user.keyboard('{Escape}');

    expect(onOpenChange).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    await user.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
