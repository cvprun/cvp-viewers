/**
 * 뷰어 레지스트리 — "이 파일을 무엇으로 열 수 있는가"의 단일 소스.
 *
 * 구 `file-preview.ts` 의 `getPreviewKinds` 를 승격한 것이다. 달라진 점 둘:
 *
 * 1. 각 뷰어가 **필요한 입력 형태**(`input`)를 선언한다. 셸은 이 값을 보고
 *    URL 만 넘길지(`url`), 부분 읽기 소스를 넘길지(`range`), 전체 바이트를
 *    읽어 넘길지(`bytes`) 를 정한다. 통 다운로드 하나로는 10GB 로그도 PDF 도
 *    아카이브도 열 수 없다.
 * 2. 판정이 점수제다 — 확장자 정확 > 저장 mime 정확 > mime 접두사 > 매직 바이트.
 *    사용자가 지정한 기본 뷰어(파일 연결)는 그 위에 얹힌다.
 *
 * 렌더링 컴포넌트와 아이콘은 여기 두지 않는다(`components/viewer-components.ts` ·
 * `components/viewer-icons.ts`). 이 모듈은 매칭만 담당해 React 없이 읽힌다
 * (`@cvprun/viewers/core`).
 *
 * host 는 자기 뷰어를 더할 수 있다(`resolveViewers` 의 `extra`). 내장 목록은
 * 읽기 전용 뷰어뿐이다.
 */

/** 뷰어가 요구하는 입력 형태. */
export type ViewerInput = 'url' | 'range' | 'bytes';

/**
 * 뷰어 식별자.
 *
 * **개명 금지** — 사용자의 "기본 프로그램" 설정이 이 문자열을 그대로 저장한다.
 * 뷰어를 없앨 때는 설정 화면이 "알 수 없는 뷰어"로 표시하고 무시한다.
 */
export type LegacyPreviewKind =
  'image' | 'video' | 'audio' | 'csv' | 'json' | 'text' | 'pointcloud' | 'model3d';

/** 내장 뷰어의 id. */
export type BuiltinViewerId =
  | LegacyPreviewKind
  | 'hex'
  | 'pdf'
  | 'font'
  | 'svg-source'
  | 'json-tree'
  | 'archive'
  | 'parquet';

/**
 * 내장 id 또는 host 가 더한 id. `(string & {})` 는 내장 id 의 자동 완성을 살린 채 임의의
 * 문자열을 받는다.
 */
export type ViewerId = BuiltinViewerId | (string & {});

/** 파일 종류 판정에 쓰는 모든 근거. */
export interface FileTypeContext {
  name: string;
  /** 소문자 확장자(점 제외). `.tar.gz` 는 `tgz` 로 정규화한다. */
  ext: string;
  /** 스토리지에 기록된 mime. 비어 있거나 generic 일 수 있다. */
  declaredMime: string;
  /** 선두 바이트로 추측한 mime. 스니핑을 안 했으면 null. */
  sniffedMime: string | null;
  size: number;
}

/** 사용자가 지정한 기본 뷰어 한 줄. */
export interface ViewerPreference {
  matchKind: 'ext' | 'mime';
  pattern: string;
  viewerId: ViewerId;
}

export interface ViewerDef {
  id: ViewerId;
  input: ViewerInput;
  /** 0 이면 이 파일에는 쓸 수 없다. 클수록 우선. */
  score(ctx: FileTypeContext): number;
  /**
   * 내장 뷰어의 이름 문구 키(`cvpViewers` 네임스페이스). host 가 더한 뷰어는 이름을
   * 확장(`ViewerExtension.label`)으로 주므로 비워 둬도 된다.
   */
  labelKey: string;
  /** `bytes` 입력 뷰어의 적재 상한. 넘으면 셸이 다운로드 안내로 떨어진다. */
  maxBytes?: number;
}

export const SCORE_EXT = 100;
export const SCORE_MIME = 80;
export const SCORE_MIME_PREFIX = 60;
export const SCORE_SNIFF = 40;
/** 달리 잡히는 것이 없을 때만 쓰이는 최저 점수(hex·코드 에디터). */
export const SCORE_FALLBACK = 1;

/** `.tar.gz` 처럼 두 마디짜리 확장자를 한 토큰으로 정규화한다. */
export function getExtension(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.tar.gz')) {
    return 'tgz';
  }
  const dotIndex = lower.lastIndexOf('.');
  return dotIndex < 0 ? '' : lower.slice(dotIndex + 1);
}

/** 파일명·mime(·스니핑 결과)에서 판정 컨텍스트를 만든다. */
export function fileTypeContext(
  name: string,
  declaredMime = '',
  options: {sniffedMime?: string | null; size?: number} = {}
): FileTypeContext {
  return {
    name,
    ext: getExtension(name),
    declaredMime: declaredMime.toLowerCase(),
    sniffedMime: options.sniffedMime ?? null,
    size: options.size ?? 0,
  };
}

interface MatchSpec {
  exts?: readonly string[];
  mimes?: readonly string[];
  mimePrefixes?: readonly string[];
  sniffed?: readonly string[];
}

function matcher(spec: MatchSpec): (ctx: FileTypeContext) => number {
  const exts = new Set(spec.exts ?? []);
  const mimes = new Set(spec.mimes ?? []);
  const sniffed = new Set(spec.sniffed ?? []);
  const prefixes = spec.mimePrefixes ?? [];

  return ctx => {
    if (ctx.ext && exts.has(ctx.ext)) {
      return SCORE_EXT;
    }
    if (ctx.declaredMime && mimes.has(ctx.declaredMime)) {
      return SCORE_MIME;
    }
    if (ctx.declaredMime && prefixes.some(p => ctx.declaredMime.startsWith(p))) {
      return SCORE_MIME_PREFIX;
    }
    if (ctx.sniffedMime && sniffed.has(ctx.sniffedMime)) {
      return SCORE_SNIFF;
    }
    return 0;
  };
}

const IMAGE_EXTS = [
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'avif',
  'ico',
] as const;

const VIDEO_EXTS = ['mp4', 'webm', 'ogv', 'mov', 'm4v'] as const;

const AUDIO_EXTS = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'aac', 'weba'] as const;

const CSV_EXTS = ['csv', 'tsv'] as const;

const JSON_EXTS = ['json', 'geojson', 'jsonl'] as const;

const PARQUET_EXTS = ['parquet'] as const;

const POINT_CLOUD_EXTS = ['ply', 'pcd'] as const;

// 메시 포맷은 three 번들 로더, CAD 포맷(step/iges)은 occt-import-js(WASM)로 로드한다.
// .ply 는 point cloud 로도 열 수 있어 두 뷰어를 모두 제공한다.
const MODEL3D_EXTS = [
  'glb',
  'gltf',
  'obj',
  'stl',
  'fbx',
  'dae',
  '3mf',
  'ply',
  'step',
  'stp',
  'iges',
  'igs',
] as const;

const TEXT_EXTS = [
  'txt',
  'log',
  'md',
  'markdown',
  'json',
  'jsonl',
  'geojson',
  'csv',
  'tsv',
  'xml',
  'yaml',
  'yml',
  'html',
  'htm',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'sh',
  'svg',
  'toml',
  'ini',
  'cfg',
  'conf',
  'sql',
  'c',
  'cpp',
  'h',
  'hpp',
  'java',
  'rs',
  'go',
  // 아래는 헥스 폴백을 걷어내면서 함께 채운 것들이다. 예전에는 여기 없어도
  // 헥스로 열려 "글자가 보이긴 했는데" 정도였지만, 이제 목록에 없는 텍스트는
  // 곧바로 내려받기 안내로 떨어진다 — 읽을 수 있는 파일을 그렇게 두면 안 된다.
  'cs',
  'kt',
  'kts',
  'swift',
  'dart',
  'rb',
  'php',
  'lua',
  'scala',
  'bash',
  'zsh',
  'bat',
  'cmd',
  'ps1',
  'vue',
  'svelte',
  'scss',
  'sass',
  'less',
  'proto',
  'graphql',
  'gql',
  'tf',
  'hcl',
  'cmake',
  'gradle',
  'nix',
  'diff',
  'patch',
  'rst',
  'tex',
  'adoc',
  'srt',
  'vtt',
  'ass',
  'properties',
  'lock',
  'env',
  'gitignore',
  'gitattributes',
  'dockerignore',
  'editorconfig',
  'npmrc',
  // 다이어그램(XML). 내장 다이어그램 뷰어가 없어 소스로 본다.
  'drawio',
  'dio',
] as const;

/** 폴더처럼 들어갈 수 있는 아카이브 확장자. */
export const ARCHIVE_EXTS = ['zip', 'cbz', 'tar', 'tgz'] as const;

const FONT_EXTS = ['ttf', 'otf', 'woff', 'woff2'] as const;

/**
 * 바이트가 곧 내용인 파일 — 헥스로 보는 것이 말이 되는 확장자.
 *
 * 헥스는 오랫동안 "무엇이든 마지막에는 열린다" 는 무조건 폴백이었다. 그 대가가
 * 컸다. `.xlsx`·`.hwp` 처럼 구조가 있는 문서까지 바이트로 늘어놓으면 읽을 것이
 * 없고, 그 자리에서 고치면 파일이 손상된다 — 열 수 있다는 사실이 곧 "여기서 고쳐도
 * 된다" 는 신호로 읽히기 때문이다. 그래서 헥스는 **정말로 바이트를 봐야 하는
 * 파일**로 한정한다. 여기에도 없고 다른 뷰어도 못 잡는 파일은 열지 않고
 * 내려받기를 권한다.
 */
const BINARY_DATA_EXTS = [
  'bin',
  'dat',
  'raw',
  'hex',
  'dump',
  'img',
  'rom',
  'fw',
  'exe',
  'dll',
  'so',
  'dylib',
  'elf',
  'ko',
  'sys',
  'efi',
  'wasm',
  'class',
  'pyc',
  'o',
  'a',
  'lib',
] as const;

/**
 * 헥스(보기·편집)를 후보에 올릴지.
 *
 * 확장자가 아예 없는 파일도 포함한다 — 달리 부를 이름이 없는 바이트 덩어리라
 * 헥스가 그 파일에 대해 할 수 있는 가장 정직한 말이다.
 */
export function isBinaryData(ctx: FileTypeContext): boolean {
  return ctx.ext === '' || (BINARY_DATA_EXTS as readonly string[]).includes(ctx.ext);
}

/**
 * 아카이브로 "들어갈" 파일인지.
 *
 * 매직 바이트(`PK`)로 판정하지 않는 것은 hwpx·docx·jar 처럼 ZIP 을 컨테이너로
 * 쓰는 **문서**가 폴더로 열리는 것을 막기 위해서다. 그런 파일도 원하면 뷰어
 * 전환 목록의 후순위 "아카이브로 보기"로 열 수 있다.
 */
export function isArchiveName(name: string): boolean {
  return (ARCHIVE_EXTS as readonly string[]).includes(getExtension(name));
}

/**
 * 등록 순서가 곧 동점일 때의 우선순위다.
 * 구 `getPreviewKinds` 의 반환 순서를 그대로 물려받는다(`.ply` → 3D 먼저).
 */
export const VIEWERS: readonly ViewerDef[] = [
  {
    id: 'pointcloud',
    input: 'bytes',
    labelKey: 'filePreview.kindPointcloud',
    score: matcher({exts: POINT_CLOUD_EXTS}),
  },
  {
    id: 'model3d',
    input: 'bytes',
    labelKey: 'filePreview.kindModel3d',
    score: matcher({exts: MODEL3D_EXTS}),
  },
  {
    id: 'image',
    input: 'url',
    labelKey: 'filePreview.kindImage',
    score: matcher({
      exts: IMAGE_EXTS,
      mimePrefixes: ['image/'],
      sniffed: [
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/bmp',
        'image/avif',
        'image/svg+xml',
      ],
    }),
  },
  {
    id: 'video',
    input: 'url',
    labelKey: 'filePreview.kindVideo',
    score: matcher({
      exts: VIDEO_EXTS,
      mimePrefixes: ['video/'],
      sniffed: ['video/mp4', 'video/webm'],
    }),
  },
  {
    id: 'audio',
    input: 'url',
    labelKey: 'filePreview.kindAudio',
    score: matcher({
      exts: AUDIO_EXTS,
      mimePrefixes: ['audio/'],
      sniffed: ['audio/ogg', 'audio/flac', 'audio/mpeg'],
    }),
  },
  {
    id: 'csv',
    input: 'range',
    labelKey: 'filePreview.kindCsv',
    score: matcher({
      exts: CSV_EXTS,
      mimes: ['text/csv', 'text/tab-separated-values'],
    }),
  },
  {
    // 읽기 전용 표. 꼬리(메타데이터)와 보이는 행의 행 그룹만 부분 읽기로 받는다.
    id: 'parquet',
    input: 'range',
    labelKey: 'fileBrowser.viewer.parquet',
    score: matcher({
      exts: PARQUET_EXTS,
      mimes: ['application/vnd.apache.parquet', 'application/x-parquet'],
      sniffed: ['application/vnd.apache.parquet'],
    }),
  },
  {
    id: 'json-tree',
    input: 'range',
    labelKey: 'filePreview.kindJson',
    score: matcher({
      exts: JSON_EXTS,
      mimes: ['application/json'],
      sniffed: ['application/json'],
    }),
  },
  {
    id: 'text',
    input: 'range',
    labelKey: 'filePreview.kindText',
    score: matcher({
      exts: TEXT_EXTS,
      mimes: ['application/xml', 'application/x-yaml'],
      mimePrefixes: ['text/'],
      sniffed: ['text/plain', 'application/xml', 'application/json'],
    }),
  },
  {
    id: 'pdf',
    input: 'url',
    labelKey: 'fileBrowser.viewer.pdf',
    score: matcher({
      exts: ['pdf'],
      mimes: ['application/pdf'],
      sniffed: ['application/pdf'],
    }),
  },
  {
    id: 'font',
    input: 'bytes',
    labelKey: 'fileBrowser.viewer.font',
    // 폰트는 통째로 있어야 등록된다. 상한을 두어 거대한 파일이 탭을 멈추지 않게.
    maxBytes: 32 * 1024 * 1024,
    score: matcher({
      exts: FONT_EXTS,
      mimePrefixes: ['font/'],
      sniffed: ['font/ttf', 'font/otf', 'font/woff', 'font/woff2'],
    }),
  },
  {
    // SVG 를 그림이 아니라 소스로 보고 싶은 사람을 위한 별도 항목. 텍스트 뷰어를
    // 그대로 쓰되 뷰어 목록·기본 프로그램 설정에서 따로 고를 수 있어야 한다.
    id: 'svg-source',
    input: 'range',
    labelKey: 'fileBrowser.viewer.svgSource',
    score: matcher({exts: ['svg'], mimes: ['image/svg+xml']}),
  },
  {
    // 아카이브는 "보는" 것이 아니라 "들어가는" 것이다. 셸에서 고르면 팝업을
    // 닫고 가상 폴더로 넘긴다. `PK` 스니핑은 점수를 낮게 둬(hwpx·docx 오탐)
    // 확장자로 잡힌 아카이브 뒤에만 온다.
    id: 'archive',
    input: 'range',
    labelKey: 'fileBrowser.viewer.archive',
    score: ctx => {
      if (isArchiveName(ctx.name)) {
        return SCORE_EXT;
      }
      return ctx.sniffedMime === 'application/zip' ? 20 : 0;
    },
  },
  {
    // 바이트를 봐야 하는 파일의 마지막 자리. 점수가 가장 낮아 늘 후보의 끝에
    // 온다. 다만 **아무 파일에나 오지는 않는다**(`isBinaryData`) — 문서를
    // 바이트로 늘어놓는 것은 도움이 아니라 오해다.
    id: 'hex',
    input: 'range',
    labelKey: 'fileBrowser.viewer.hex',
    score: ctx => (isBinaryData(ctx) ? SCORE_FALLBACK : 0),
  },
];

/**
 * 기본 프로그램 설정 화면이 늘어놓는 파일 종류.
 *
 * 레지스트리가 아는 확장자를 사람이 읽을 묶음으로 나눈 것이다. 여기 없는
 * 확장자도 "직접 지정" 으로 규칙을 만들 수 있으므로 이 목록은 완전할 필요가
 * 없고, 흔한 것부터 보여 주면 된다.
 */
export const EXTENSION_GROUPS: readonly {
  /** i18n 키(common: `accountFileAssociations.groups.*`). */
  labelKey: string;
  exts: readonly string[];
}[] = [
  {labelKey: 'accountFileAssociations.groups.image', exts: IMAGE_EXTS},
  {
    labelKey: 'accountFileAssociations.groups.media',
    exts: [...VIDEO_EXTS, ...AUDIO_EXTS],
  },
  {
    labelKey: 'accountFileAssociations.groups.document',
    exts: ['pdf', 'md', 'markdown', 'drawio', 'dio'],
  },
  {
    labelKey: 'accountFileAssociations.groups.data',
    exts: [
      ...CSV_EXTS,
      ...PARQUET_EXTS,
      ...JSON_EXTS,
      'xml',
      'yaml',
      'yml',
      'txt',
      'log',
    ],
  },
  {
    labelKey: 'accountFileAssociations.groups.code',
    exts: ['js', 'jsx', 'ts', 'tsx', 'py', 'sh', 'sql', 'html', 'css'],
  },
  {labelKey: 'accountFileAssociations.groups.archive', exts: ARCHIVE_EXTS},
  {
    labelKey: 'accountFileAssociations.groups.threeD',
    exts: [...POINT_CLOUD_EXTS, 'glb', 'gltf', 'obj', 'stl', 'step'],
  },
  {labelKey: 'accountFileAssociations.groups.font', exts: FONT_EXTS},
];

/**
 * 구 `PreviewKind` ↔ 뷰어 id 대응.
 *
 * 파일 정보의 대분류(`getFileCategory`)처럼 굵은 종류만 알면 되는 곳이 쓴다.
 * hex·pdf 같은 새 항목이 아무리 늘어도 그 자리가 흔들리지 않도록, 옛 이름을 가진
 * 뷰어만 옛 이름으로 돌려준다.
 */
const LEGACY_KIND_BY_VIEWER = new Map<string, LegacyPreviewKind>([
  ['image', 'image'],
  ['video', 'video'],
  ['audio', 'audio'],
  ['csv', 'csv'],
  ['json-tree', 'json'],
  ['text', 'text'],
  ['pointcloud', 'pointcloud'],
  ['model3d', 'model3d'],
]);

/** `resolveViewers` · `getViewer` 의 선택 항목. */
export interface ResolveOptions {
  /**
   * host 가 더한 뷰어. 내장 id 와 같은 id 는 그 내장 뷰어를 바꾼다(등록 순서는 내장
   * 자리를 그대로 쓴다). 새 id 는 같은 점수의 내장 뷰어보다 앞에 온다 — host 가 일부러
   * 더한 뷰어이기 때문이다. 뒤에 두고 싶으면 점수를 낮게 준다.
   */
  extra?: readonly ViewerDef[];
}

/** 내장 목록에 `extra` 를 얹은 목록(동점 정렬 순서). */
function viewerList(extra: readonly ViewerDef[] = []): readonly ViewerDef[] {
  if (extra.length === 0) {
    return VIEWERS;
  }
  const byId = new Map(extra.map(def => [def.id, def]));
  const builtinIds = new Set<string>(VIEWERS.map(def => def.id));
  const added = extra.filter(def => !builtinIds.has(def.id));
  return [...added, ...VIEWERS.map(def => byId.get(def.id) ?? def)];
}

export function getViewer(
  id: ViewerId,
  options: ResolveOptions = {}
): ViewerDef | undefined {
  return viewerList(options.extra).find(def => def.id === id);
}

/**
 * 사용자가 이 파일에 지정한 기본 뷰어를 고른다.
 * 확장자 규칙이 mime 규칙을 이긴다 — 더 좁은 지정이기 때문이다.
 */
export function pickPreferredViewer(
  ctx: FileTypeContext,
  prefs: readonly ViewerPreference[] = []
): ViewerId | null {
  const byExt = prefs.find(
    p => p.matchKind === 'ext' && ctx.ext && p.pattern === ctx.ext
  );
  if (byExt) {
    return byExt.viewerId;
  }
  const mime = ctx.declaredMime || ctx.sniffedMime || '';
  if (!mime) {
    return null;
  }
  const exact = prefs.find(p => p.matchKind === 'mime' && p.pattern === mime);
  if (exact) {
    return exact.viewerId;
  }
  const wildcard = prefs.find(
    p =>
      p.matchKind === 'mime' &&
      p.pattern.endsWith('/*') &&
      mime.startsWith(p.pattern.slice(0, -1))
  );
  return wildcard?.viewerId ?? null;
}

/**
 * 이 파일을 열 수 있는 뷰어를 좋은 순서로 돌려준다.
 * 첫 항목이 기본 뷰어다. 사용자가 지정한 기본 뷰어는 맨 앞으로 끌어올린다.
 */
export function resolveViewers(
  ctx: FileTypeContext,
  prefs: readonly ViewerPreference[] = [],
  options: ResolveOptions = {}
): ViewerDef[] {
  // 등록 순서가 동점일 때의 기준이다.
  const scored = viewerList(options.extra)
    .map((def, order) => ({def, order, score: def.score(ctx)}))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(entry => entry.def);

  const preferred = pickPreferredViewer(ctx, prefs);
  if (!preferred) {
    return scored;
  }
  const index = scored.findIndex(def => def.id === preferred);
  if (index <= 0) {
    return scored;
  }
  return [scored[index], ...scored.slice(0, index), ...scored.slice(index + 1)];
}

/**
 * 팝업을 열었을 때 처음 고를 뷰어.
 *
 * 사용자가 그 종류의 기본으로 지정한 뷰어가 후보에 있으면 그것을, 없으면 가장 잘
 * 맞는 뷰어(`defs` 의 첫 항목)를 고른다. `defs` 는 `resolveViewers` 의 결과다 —
 * host 가 더한 뷰어가 들었으면 사용자의 기본 지정도 그 뷰어를 가리킬 수 있다.
 */
export function pickInitialViewer(
  defs: readonly ViewerDef[],
  ctx: FileTypeContext,
  prefs: readonly ViewerPreference[] = []
): ViewerDef | null {
  const preferred = pickPreferredViewer(ctx, prefs);
  if (preferred) {
    const hit = defs.find(def => def.id === preferred);
    if (hit) {
      return hit;
    }
  }
  return defs[0] ?? null;
}

/**
 * 구 API 호환. `FileInfoDialog` 의 대분류가 쓰는 8종만 돌려준다 —
 * hex·pdf 같은 새 뷰어가 늘어도 그 대분류가 흔들리지 않게 한다.
 */
export function getPreviewKinds(name: string, mimeType: string): LegacyPreviewKind[] {
  const kinds: LegacyPreviewKind[] = [];
  for (const def of resolveViewers(fileTypeContext(name, mimeType))) {
    const legacy = LEGACY_KIND_BY_VIEWER.get(def.id);
    if (legacy && !kinds.includes(legacy)) {
      kinds.push(legacy);
    }
  }
  return kinds;
}
