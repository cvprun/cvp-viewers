/**
 * jsdom 에서 가상 스크롤을 재는 척한다.
 *
 * `@tanstack/react-virtual` 은 스크롤 컨테이너의 크기를 실제로 측정한다.
 * jsdom 은 모든 요소를 0×0 으로 보고하므로 "보이는 줄이 없다" 가 되어 가상화
 * 뷰어가 아무것도 그리지 않는다. 테스트에서만 크기를 부여한다.
 */

import {vi} from 'vitest';

export const VIRTUAL_VIEWPORT = {width: 900, height: 600};

/** `beforeEach` 에서 부른다. `vi.restoreAllMocks()` 로 되돌아간다. */
export function stubVirtualLayout(): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: VIRTUAL_VIEWPORT.width,
    bottom: VIRTUAL_VIEWPORT.height,
    width: VIRTUAL_VIEWPORT.width,
    height: VIRTUAL_VIEWPORT.height,
    toJSON: () => ({}),
  } as DOMRect);

  for (const [prop, value] of [
    ['clientWidth', VIRTUAL_VIEWPORT.width],
    ['clientHeight', VIRTUAL_VIEWPORT.height],
    ['offsetWidth', VIRTUAL_VIEWPORT.width],
    ['offsetHeight', VIRTUAL_VIEWPORT.height],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get: () => value,
    });
  }
}
