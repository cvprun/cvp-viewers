import {useEffect} from 'react';
import type {ReactNode} from 'react';

import {createPortal} from 'react-dom';

import type {ToolbarSlot} from '@/components/types';

export interface PaneToolbarSlotProps {
  slot?: ToolbarSlot;
  /** 셸 하단 바에 그릴 내용. */
  children: ReactNode;
}

/**
 * pane 의 도구 모음을 셸 하단 바에 그려 주는 어댑터.
 *
 * portal 이라 pane 이 다시 렌더될 때 도구도 자연스럽게 갱신된다. 노드를 셸의
 * state 로 올리던 초기 구현은 무한 렌더 고리를 만들었다 — pane 이 렌더마다 새
 * 노드를 만들고, 그 노드가 셸을 렌더시키고, 그 렌더가 또 새 노드를 만들었다.
 */
export default function PaneToolbarSlot({slot, children}: PaneToolbarSlotProps) {
  const setPresent = slot?.setPresent;

  useEffect(() => {
    if (!setPresent) {
      return;
    }
    setPresent(true);
    return () => setPresent(false);
  }, [setPresent]);

  if (!slot?.container) {
    return null;
  }
  return createPortal(children, slot.container);
}
