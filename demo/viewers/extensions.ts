/**
 * 데모가 뷰어 셸에 더하는 뷰어(`extraViewers`). 매칭 규칙과 로더는 모듈 상수다 — 셸은 로더 함수로 pane 모듈을
 * 기억하므로 렌더마다 새 함수를 만들면 다시 받는다.
 */
import {ClipboardList} from 'lucide-react';

import {SCORE_EXT} from '@cvprun/viewers/core';
import type {ViewerDef} from '@cvprun/viewers/core';
import type {ViewerExtension} from '@cvprun/viewers';

export const CVP_JSON_VIEWER_ID = 'demo:cvp-json';

/** `*.cvp.json` 만 잡는다. 같은 파일의 JSON 트리(확장자 `json`)보다 앞선다. */
export function isCvpJsonName(name: string): boolean {
  return name.toLowerCase().endsWith('.cvp.json');
}

const CVP_JSON_DEF: ViewerDef = {
  id: CVP_JSON_VIEWER_ID,
  input: 'bytes',
  maxBytes: 32 * 1024 * 1024,
  labelKey: '',
  score: ctx => (isCvpJsonName(ctx.name) ? SCORE_EXT + 1 : 0),
};

const loadCvpJson = () => import('~/viewers/CvpJsonPane');

/** 이름은 번역한 글자로 준다. 언어가 바뀔 때만 다시 만든다(`useMemo`). */
export function demoViewers(label: string): readonly ViewerExtension[] {
  return [{def: CVP_JSON_DEF, label, icon: ClipboardList, load: loadCvpJson}];
}
