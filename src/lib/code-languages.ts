/**
 * 코드 강조 언어 표 — 확장자로 언어를 정하고 그 CodeMirror 언어 모듈을 부를 때 받는다.
 *
 * 언어 모듈은 무겁다(여덟 개를 묶으면 텍스트 뷰어 조각이 300 kB 넘게 커진다). 그래서 언어마다 동적
 * `import()` 로 두고, 그 언어의 파일을 열 때만 받는다.
 */

import {getExtension} from '@/lib/viewers/registry';

import type {Extension} from '@codemirror/state';

export type LanguageId =
  | 'plaintext'
  | 'javascript'
  | 'json'
  | 'python'
  | 'html'
  | 'css'
  | 'markdown'
  | 'sql'
  | 'yaml';

export interface LanguageDef {
  id: LanguageId;
  /** CodeMirror 언어 확장을 받아 만든다. plaintext 는 강조가 없어 생략한다. */
  load?: () => Promise<Extension>;
}

/** 지원 언어 표. */
export const LANGUAGES: readonly LanguageDef[] = [
  {id: 'plaintext'},
  {
    id: 'javascript',
    load: () =>
      import('@codemirror/lang-javascript').then(m =>
        m.javascript({jsx: true, typescript: true})
      ),
  },
  {id: 'json', load: () => import('@codemirror/lang-json').then(m => m.json())},
  {id: 'python', load: () => import('@codemirror/lang-python').then(m => m.python())},
  {id: 'html', load: () => import('@codemirror/lang-html').then(m => m.html())},
  {id: 'css', load: () => import('@codemirror/lang-css').then(m => m.css())},
  {
    id: 'markdown',
    load: () => import('@codemirror/lang-markdown').then(m => m.markdown()),
  },
  {id: 'sql', load: () => import('@codemirror/lang-sql').then(m => m.sql())},
  {id: 'yaml', load: () => import('@codemirror/lang-yaml').then(m => m.yaml())},
];

/** 파일 확장자 → 에디터 언어. 미지정은 plaintext. */
const EXT_LANGUAGE: Record<string, LanguageId> = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'javascript',
  tsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonl: 'json',
  geojson: 'json',
  py: 'python',
  html: 'html',
  htm: 'html',
  xml: 'html',
  svg: 'html',
  css: 'css',
  md: 'markdown',
  markdown: 'markdown',
  sql: 'sql',
  yaml: 'yaml',
  yml: 'yaml',
};

export function languageForName(name: string): LanguageId {
  return EXT_LANGUAGE[getExtension(name)] ?? 'plaintext';
}

export function languageById(id: LanguageId): LanguageDef {
  return LANGUAGES.find(lang => lang.id === id) ?? LANGUAGES[0];
}
