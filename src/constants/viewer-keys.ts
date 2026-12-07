/**
 * 파일 브라우저 팝업의 키보드 단축키 — 단일 소스.
 *
 * 셸이 `←/→` 를 소유하고, 뷰어는 필요할 때만 가로챈다(확대된 이미지의 팬).
 * 두 곳에서 각자 키를 처리하면 확대 상태에서 화살표가 팬과 파일 이동을 동시에
 * 하거나, 어느 쪽도 하지 않는다.
 */

/** 셸이 처리하는 동작. */
export type FileBrowserAction =
  'prev' | 'next' | 'first' | 'last' | 'toggleStrip' | 'toggleInfo' | 'close';

export interface KeyBinding {
  action: FileBrowserAction;
  /** `KeyboardEvent.key` 값. */
  keys: readonly string[];
  /** Shift 를 함께 눌러야 하는지. undefined 면 무관. */
  shift?: boolean;
  /** 도움말에 보여 줄 i18n 키. */
  labelKey: string;
  /** 도움말에 보여 줄 표기. */
  hint: string;
}

export const FILE_BROWSER_KEYS: readonly KeyBinding[] = [
  {
    action: 'prev',
    keys: ['ArrowLeft', 'PageUp'],
    labelKey: 'fileBrowser.keys.prev',
    hint: '← / PgUp',
  },
  {
    action: 'next',
    keys: ['ArrowRight', 'PageDown'],
    labelKey: 'fileBrowser.keys.next',
    hint: '→ / PgDn',
  },
  {
    action: 'next',
    keys: [' '],
    shift: false,
    labelKey: 'fileBrowser.keys.next',
    hint: 'Space',
  },
  {
    action: 'prev',
    keys: [' '],
    shift: true,
    labelKey: 'fileBrowser.keys.prev',
    hint: 'Shift+Space',
  },
  {action: 'first', keys: ['Home'], labelKey: 'fileBrowser.keys.first', hint: 'Home'},
  {action: 'last', keys: ['End'], labelKey: 'fileBrowser.keys.last', hint: 'End'},
  {
    action: 'toggleStrip',
    keys: ['s', 'S'],
    labelKey: 'fileBrowser.keys.strip',
    hint: 'S',
  },
  {
    action: 'toggleInfo',
    keys: ['i', 'I'],
    labelKey: 'fileBrowser.keys.info',
    hint: 'I',
  },
];

/** 화살표로 형제 이동을 시도하는 동작. 뷰어가 가로챌 수 있다. */
export const ARROW_ACTIONS: Partial<Record<FileBrowserAction, 'left' | 'right'>> = {
  prev: 'left',
  next: 'right',
};

/** 입력 중인 요소에서는 단축키를 잡지 않는다. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

/** 눌린 키에 대응하는 동작을 찾는다. 없으면 null. */
export function resolveAction(event: {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): FileBrowserAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  const match = FILE_BROWSER_KEYS.find(
    binding =>
      binding.keys.includes(event.key) &&
      (binding.shift === undefined || binding.shift === event.shiftKey)
  );
  return match?.action ?? null;
}
