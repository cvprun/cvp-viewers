import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';

import {describe, expect, it} from 'vitest';

/**
 * 라이브러리(src/)와 데모 앱(demo/)의 경계 시험(docs/guides/demo-app.md). ESLint 의 `no-restricted-imports`
 * 는 `import` 선언만 본다. 동적 `import('…')` · 타입의 `import('…')` · `new URL('…')` · `vi.mock('…')` 의
 * 경로는 이 시험이 소스 글자를 읽어 같은 규칙으로 본다.
 *
 * 이 저장소는 한 줄을 더 본다: `src/core.ts` 에서 닿는 모듈은 React · 아이콘 · DOM 의 화면 전역을 쓰지 않는다
 * (docs/guides/api.md 의 "진입점").
 */

const REPO_DIR = join(__dirname, '..');
const PKG = JSON.parse(readFileSync(join(REPO_DIR, 'package.json'), 'utf8')) as {
  name: string;
  exports: Record<string, unknown>;
};

/** 데모가 가져와도 되는 패키지 경로: exports 의 JS 진입점과 CSS. */
const PUBLIC_SPECIFIERS = new Set(
  Object.keys(PKG.exports)
    .filter(key => key !== './package.json')
    .map(key => (key === '.' ? PKG.name : `${PKG.name}/${key.slice(2)}`))
);

/** 소스에서 주석을 지운다. 문자열 · 템플릿 문자열 안의 `//` · `/*` 는 그대로 둔다. */
function stripComments(source: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\') {
        out += next ?? '';
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      i = end === -1 ? source.length : end;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const block = source.slice(i, end === -1 ? source.length : end + 2);
      // 줄 번호가 어긋나지 않게 줄바꿈은 남긴다.
      out += block.replace(/[^\n]/g, '');
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
    }
    out += ch;
    i += 1;
  }
  return out;
}

interface ImportSpecifier {
  path: string;
  line: number;
}

const SPECIFIER_PATTERNS: readonly RegExp[] = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g,
  /\bnew\s+URL\s*\(\s*['"`]([^'"`]+)['"`]/g,
  /\bvi\s*\.\s*(?:mock|doMock|unmock|importActual|importMock)\s*\(\s*['"`]([^'"`]+)['"`]/g,
];

/** 소스가 가리키는 모듈 경로를 모두 뽑는다(주석 안의 글자는 무시). */
function importSpecifiers(source: string): ImportSpecifier[] {
  const code = stripComments(source);
  const found: ImportSpecifier[] = [];
  for (const pattern of SPECIFIER_PATTERNS) {
    for (const match of code.matchAll(pattern)) {
      const index = match.index ?? 0;
      found.push({
        path: match[1],
        line: code.slice(0, index).split('\n').length,
      });
    }
  }
  return found.sort((a, b) => a.line - b.line || a.path.localeCompare(b.path));
}

/** 라이브러리 안의 파일이 가져와서는 안 되는 경로인가. */
function violatesLibrary(path: string): boolean {
  return (
    path.startsWith('~/') ||
    path.startsWith('./') ||
    path.startsWith('../') ||
    path === PKG.name ||
    path.startsWith(`${PKG.name}/`)
  );
}

/** 데모 앱 안의 파일이 가져와서는 안 되는 경로인가. */
function violatesDemo(path: string): boolean {
  if (path.startsWith('@/') || path.startsWith('./') || path.startsWith('../')) {
    return true;
  }
  if (path === PKG.name || path.startsWith(`${PKG.name}/`)) {
    return !PUBLIC_SPECIFIERS.has(path);
  }
  return false;
}

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function violations(files: string[], test: (path: string) => boolean): string[] {
  const out: string[] = [];
  for (const file of files) {
    for (const spec of importSpecifiers(readFileSync(file, 'utf8'))) {
      if (test(spec.path)) {
        out.push(`${relative(REPO_DIR, file)}:${spec.line} ${spec.path}`);
      }
    }
  }
  return out;
}

describe('importSpecifiers', () => {
  it('collects static, side-effect, dynamic, type, URL and mock specifiers', () => {
    const source = [
      "import {a} from '@/lib/a';",
      "import '@/index.css';",
      "const b = await import('@/lib/b');",
      "type C = import('@/types/c').C;",
      "new Worker(new URL('@/lib/d.ts', import.meta.url));",
      "vi.mock('@/hooks/e', () => ({}));",
      "const f = await vi.importActual('@/lib/f');",
      "export {g} from './g';",
    ].join('\n');
    expect(importSpecifiers(source)).toEqual([
      {path: '@/lib/a', line: 1},
      {path: '@/index.css', line: 2},
      {path: '@/lib/b', line: 3},
      {path: '@/types/c', line: 4},
      {path: '@/lib/d.ts', line: 5},
      {path: '@/hooks/e', line: 6},
      {path: '@/lib/f', line: 7},
      {path: './g', line: 8},
    ]);
  });

  it('ignores text inside comments but keeps strings that contain comment markers', () => {
    const source = [
      "// import {x} from '@/lib/x';",
      "/* vi.mock('@/hooks/y') */",
      "const url = 'https://example.com/a'; import {z} from '@/lib/z';",
    ].join('\n');
    expect(importSpecifiers(source)).toEqual([{path: '@/lib/z', line: 3}]);
  });
});

describe('boundary rules', () => {
  it('lets the library import only src/ and npm packages', () => {
    expect(violatesLibrary('@/lib/a')).toBe(false);
    expect(violatesLibrary('react')).toBe(false);
    expect(violatesLibrary('~/host/store')).toBe(true);
    expect(violatesLibrary('./a')).toBe(true);
    expect(violatesLibrary('../a')).toBe(true);
    expect(violatesLibrary(PKG.name)).toBe(true);
  });

  it('lets the demo import only demo/, the public entries and npm packages', () => {
    expect(violatesDemo('~/host/store')).toBe(false);
    expect(violatesDemo(PKG.name)).toBe(false);
    expect(violatesDemo(`${PKG.name}/style.css`)).toBe(false);
    expect(violatesDemo('react')).toBe(false);
    expect(violatesDemo(`${PKG.name}/lib/internal`)).toBe(true);
    expect(violatesDemo('@/lib/a')).toBe(true);
    expect(violatesDemo('./a')).toBe(true);
  });
});

describe('repository boundaries', () => {
  it('the library imports only src/ and npm packages', () => {
    // 이 파일은 시험용 글자(`'./g'` 등)를 담고 있어 뺀다.
    const files = sourceFiles(join(REPO_DIR, 'src')).filter(
      file => file !== join(REPO_DIR, 'src', 'boundary.test.ts')
    );
    expect(violations(files, violatesLibrary)).toEqual([]);
  });

  it('the demo app imports only demo/, the public entries and npm packages', () => {
    const files = [
      ...sourceFiles(join(REPO_DIR, 'demo')),
      ...sourceFiles(join(REPO_DIR, '.storybook')),
    ];
    expect(violations(files, violatesDemo)).toEqual([]);
  });
});

/** `core` 진입점이 닿는 모듈이 가져와서는 안 되는 패키지. */
const CORE_FORBIDDEN_PACKAGES = [
  'react',
  'react-dom',
  'react-i18next',
  'lucide-react',
  'sonner',
];

/**
 * `core` 진입점이 닿는 모듈이 쓰지 않는 화면 전역. `Blob` · `File` · `fetch` · `DecompressionStream` 같은 플랫폼
 * API 는 Worker 에도 있으므로 쓴다.
 */
const SCREEN_GLOBALS =
  /\b(document|window|navigator|localStorage|HTMLElement|requestAnimationFrame)\b/;

/** `@/…` 경로를 src/ 의 파일로 푼다. */
function resolveLibrary(spec: string): string | null {
  const base = join(REPO_DIR, 'src', spec.slice(2));
  for (const candidate of [
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** 진입점에서 `@/…` 를 따라 닿는 모듈을 모두 모은다(타입만 가져오는 줄도 따라간다). */
function reachable(entry: string): string[] {
  const seen = new Set<string>([entry]);
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const spec of importSpecifiers(readFileSync(file, 'utf8'))) {
      if (!spec.path.startsWith('@/')) continue;
      const target = resolveLibrary(spec.path);
      if (target && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return [...seen];
}

/** 가져오는 패키지의 이름(`@scope/name` · `name`). 하위 경로는 뗀다. */
function packageName(spec: string): string {
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

/** 따옴표 안의 글자를 지운다(문구의 낱말을 화면 전역으로 잘못 읽지 않는다). */
function stripStrings(code: string): string {
  return code.replace(/(['"`])(?:\\.|(?!\1)[^\\\n])*\1/g, '""');
}

describe('core entry', () => {
  it('reaches no React, icon or screen global', () => {
    const entry = join(REPO_DIR, 'src', 'core.ts');
    const problems: string[] = [];
    for (const file of reachable(entry)) {
      const source = readFileSync(file, 'utf8');
      for (const spec of importSpecifiers(source)) {
        if (CORE_FORBIDDEN_PACKAGES.includes(packageName(spec.path))) {
          problems.push(`${relative(REPO_DIR, file)}:${spec.line} ${spec.path}`);
        }
      }
      const code = stripStrings(stripComments(source));
      code.split('\n').forEach((line, i) => {
        const match = SCREEN_GLOBALS.exec(line);
        if (match) problems.push(`${relative(REPO_DIR, file)}:${i + 1} ${match[1]}`);
      });
      if (file.endsWith('.tsx')) problems.push(`${relative(REPO_DIR, file)} (.tsx)`);
    }
    expect(problems).toEqual([]);
  });

  it('finds forbidden packages by name, not by prefix', () => {
    expect(packageName('react-dom/client')).toBe('react-dom');
    expect(packageName('@scope/pkg/sub')).toBe('@scope/pkg');
    expect(CORE_FORBIDDEN_PACKAGES.includes(packageName('react-virtual'))).toBe(false);
  });
});
