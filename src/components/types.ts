/**
 * 뷰어 pane 의 공통 계약.
 *
 * 적재는 셸(`ViewerShell`)이 전담한다 — 뷰어마다 로딩·진행률·오류 UI 를 다시
 * 만들면 화면마다 달라지고, 무엇보다 "이 뷰어가 바이트를 어떻게 받는가"가
 * 레지스트리의 `input` 선언과 어긋나기 시작한다. pane 은 받은 것을 그리기만 한다.
 */

import type {ComponentType, MutableRefObject} from 'react';

import type {FileSource} from '@/lib/file-source';
import type {FileTypeContext, ViewerDef} from '@/lib/viewers/registry';

export interface ToolbarSlot {
  /** 도구를 그릴 DOM 노드. 아직 없으면 null. */
  container: HTMLElement | null;
  /** 도구가 붙었는지 셸에 알린다. 마운트·언마운트 때만 부른다. */
  setPresent(present: boolean): void;
}

export interface ViewerPaneProps {
  /** 원본 소스. `input: 'range'` pane 이 직접 부분 읽기를 한다. */
  source: FileSource;
  ctx: FileTypeContext;
  /** `input: 'url'` pane 에만 채워진다. */
  objectUrl?: string;
  /** `input: 'bytes'` pane 에만 채워진다. */
  data?: ArrayBuffer;
  /**
   * 셸 하단 바에 도구를 그릴 자리.
   *
   * React 노드를 셸의 state 로 올리지 않는다 — 렌더마다 새 노드를 만드는 pane 이
   * 셸을 다시 렌더시키고, 그 렌더가 또 새 노드를 만드는 고리가 생긴다. 대신
   * 셸이 내준 DOM 컨테이너에 portal 로 그리고, 도구가 있는지 여부만 마운트·
   * 언마운트 때 한 번씩 알린다.
   */
  toolbarSlot?: ToolbarSlot;
  /**
   * 화살표 키를 이 뷰어가 소비했는지 셸에 알리는 훅. `true` 를 돌려주면 셸은
   * 형제 파일로 이동하지 않는다(확대된 이미지의 팬 등).
   */
  arrowInterceptRef?: MutableRefObject<((dir: 'left' | 'right') => boolean) | null>;
}

/**
 * host 가 더하는 뷰어 하나(`ViewerShell` 의 `extraViewers`, docs/guides/api.md "확장 뷰어").
 *
 * 매칭(`def`)은 레지스트리의 뷰어와 같은 규칙으로 점수를 매긴다. `def.id` 가 내장 id 와 같으면 그
 * 내장 뷰어를 바꾼다. pane 은 `load` 로 늦게 읽는다 — 셸이 마운트 전에 받아 둔다.
 */
export interface ViewerExtension {
  /** 매칭 규칙. `labelKey` 는 쓰지 않는다(이름은 `label`). */
  def: ViewerDef;
  /** 메뉴에 보일 이름(이미 번역한 글자). */
  label: string;
  /** 메뉴의 아이콘. 없으면 일반 파일 아이콘이다. */
  icon?: ComponentType<{className?: string}>;
  /** pane 의 지연 로더. */
  load(): Promise<{default: ComponentType<ViewerPaneProps>}>;
}
