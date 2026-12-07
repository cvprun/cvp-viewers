/**
 * 코드 강조 언어 레지스트리 — 코드 에디터 앱과 파일 브라우저의 텍스트 뷰어가
 * 같은 표를 쓴다.
 *
 * 확장자 판정이 두 벌이면 같은 파일이 한쪽에서는 강조되고 다른 쪽에서는
 * plaintext 로 표시된다. CodeMirror 언어 모듈은 무겁기 때문에 팩토리로만 두고
 * 실제 로딩은 쓰는 쪽에서 한다.
 */

import {css} from '@codemirror/lang-css';
import {html} from '@codemirror/lang-html';
import {javascript} from '@codemirror/lang-javascript';
import {json} from '@codemirror/lang-json';
import {markdown} from '@codemirror/lang-markdown';
import {python} from '@codemirror/lang-python';
import {sql} from '@codemirror/lang-sql';
import {yaml} from '@codemirror/lang-yaml';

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
  /** CodeMirror 언어 확장 팩토리. plaintext 는 강조가 없어 생략한다. */
  extension?: () => Extension;
  /** 내려받기 파일 확장자. */
  ext: string;
  /** 예제 코드(에디터 앱의 시작 문서). */
  sample: string;
}

/** 지원 언어 레지스트리(선택 순서 = 표시 순서). */
export const LANGUAGES: readonly LanguageDef[] = [
  {id: 'plaintext', ext: 'txt', sample: ''},
  {
    id: 'javascript',
    extension: () => javascript({jsx: true, typescript: true}),
    ext: 'js',
    sample:
      'function greet(name) {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet("CVP"));\n',
  },
  {
    id: 'json',
    extension: () => json(),
    ext: 'json',
    sample:
      '{\n  "name": "cvp",\n  "version": "1.0.0",\n  "features": ["vision", "ml"]\n}\n',
  },
  {
    id: 'python',
    extension: () => python(),
    ext: 'py',
    sample:
      'def greet(name: str) -> str:\n    return f"Hello, {name}!"\n\n\nprint(greet("CVP"))\n',
  },
  {
    id: 'html',
    extension: () => html(),
    ext: 'html',
    sample:
      '<!doctype html>\n<html>\n  <body>\n    <h1>Hello, CVP!</h1>\n  </body>\n</html>\n',
  },
  {
    id: 'css',
    extension: () => css(),
    ext: 'css',
    sample:
      '.button {\n  color: white;\n  background: #2563eb;\n  border-radius: 0.5rem;\n}\n',
  },
  {
    id: 'markdown',
    extension: () => markdown(),
    ext: 'md',
    sample: '# Hello, CVP\n\n- Vision\n- Machine Learning\n\n**Bold** and _italic_.\n',
  },
  {
    id: 'sql',
    extension: () => sql(),
    ext: 'sql',
    sample:
      'SELECT id, name\nFROM projects\nWHERE active = true\nORDER BY created_at DESC;\n',
  },
  {
    id: 'yaml',
    extension: () => yaml(),
    ext: 'yaml',
    sample: 'name: cvp\nfeatures:\n  - vision\n  - ml\n',
  },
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
