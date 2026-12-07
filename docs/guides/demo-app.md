# 데모 앱

`demo/` 는 라이브러리를 쓰는 서버 없는 정적 웹 앱이다. 파일 · 폴더 · zip 을 끌어다 놓으면 브라우저 메모리에서
미리 본다. 새로 고치면 놓은 파일이 사라진다.

## 화면

| 파일                       | 하는 일                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `App.tsx`                  | 위 막대 · 빈 화면 또는 브라우저 · 파일 고르기 · 놓기 덮개 · 모두 지우기 확인 · 알림                         |
| `store/tree.ts`            | 메모리 트리(경로 → `{name, path, size, file, source}`) · 지금 자리 · 기본 뷰어 규칙. `useSyncExternalStore` |
| `intake/ingest.ts`         | 놓거나 고른 파일을 지금 폴더 아래에 넣는다. 같은 경로는 바꾼다                                              |
| `chrome/files.ts`          | 놓은 폴더를 `webkitGetAsEntry` 로 읽어 상대 경로를 지킨다                                                   |
| `screens/Browser.tsx`      | 경로 막대 · 목록 · `ViewerShell`                                                                            |
| `screens/ArchiveFolder.ts` | 아카이브 목차(`openArchive`)를 폴더처럼 나열하고 항목마다 소스(`createArchiveEntrySource`)를 만든다         |
| `screens/type-context.ts`  | 뷰어에 줄 종류 판정: `fileTypeContext` 에 앞 4 KB 의 `sniffMime` 을 더한다                                  |
| `viewers/`                 | 데모가 더한 확장 뷰어                                                                                       |

상태는 이 탭의 메모리에만 있다. 새로 고치면 놓은 파일과 기본 뷰어 규칙이 사라진다. 모두 지우기는 파일만 지우고 기본
뷰어 규칙은 남긴다.

### 목록과 뷰어

지금 폴더의 파일이 `ViewerShell` 의 `items` 다. 화살표 · 목록 보기가 이 순서(폴더 먼저, 이름 순, 숫자는 값 순)를
따른다. 아카이브(`isArchiveName`)는 목록에서 누르면 폴더처럼 들어간다. 다른 파일을 뷰어 메뉴의 "아카이브로 보기"
로 열면 `onEnterArchive` 가 그 파일로 들어간다. 아카이브 안에서는 그 메뉴를 주지 않는다(아카이브 안의 아카이브는
열지 않는다). 아카이브 안에서 파일을 놓으면 그 아카이브가 있는 폴더에 들어간다.

셸에는 종류 판정이 끝난 뒤에 소스를 준다. 셸이 스스로 만드는 판정은 이름과 선언된 타입만 보므로, 먼저 주면 이름으로
고른 뷰어가 잠깐 떴다가 바뀐다. 스니핑 덕에 확장자가 없는 글(`README`)은 텍스트로 열리고 메뉴에 헥스가 함께 있다.

### 확장 뷰어

`viewers/extensions.ts` 가 `.cvp.json`(labeling 앱들의 CVP 매니페스트)을 요약하는 `CvpJsonPane` 을 `extraViewers`
로 더한다. 점수는 확장자 점수보다 1 높아 JSON 뷰어보다 앞에 온다. 정의와 로더는 모듈 상수다 — 셸이 로더 함수로
pane 모듈을 기억하므로 렌더마다 새 함수를 만들면 다시 받는다. 이름만 언어가 바뀔 때 다시 만든다.

### 문구

데모의 문구는 네임스페이스 `demo` 이고 `i18n/locales/{ko,en}.json` 에 있다. 뷰어의 문구는 라이브러리의
`viewersI18n` 을 같은 i18next 에 등록한다(`i18n/index.ts`). 빠뜨리면 뷰어가 문구 키를 그대로 보인다.
`i18n/locales.test.ts` 가 두 언어의 키가 같고 코드가 쓰는 키가 모두 있는지 본다.

## 경계

| 자리         | 가져올 수 있는 것                                                      |
| ------------ | ---------------------------------------------------------------------- |
| `src/`       | `@/…`(자기 `src/`)와 npm 패키지                                        |
| `demo/`      | `~/…`(자기 `demo/`) · `@cvprun/viewers` 와 그 공개 진입점 · npm 패키지 |
| `e2e-tests/` | Playwright 와 Node 내장 모듈                                           |

ESLint `no-restricted-imports` 가 편집 중에 알리고, `src/boundary.test.ts` 가 동적 `import()` · `new URL()` ·
`vi.mock()` 의 경로까지 본다. 데모는 패키지 이름으로만 라이브러리를 가져오므로 공개 진입점에 없는 것은 쓰지
못한다. 개발 · 빌드에서는 `scripts/package-info.mjs` 의 별칭이 패키지 이름을 `src/` 로 잇는다.

`src/core.ts` 에서 닿는 모듈은 React · `lucide-react` · DOM 의 화면 전역을 쓰지 않는다. `src/boundary.test.ts` 의
"core entry" 시험이 진입점에서 `@/…` 를 따라가며 본다.

## 부수 효과

루트 `package.json` 의 `"sideEffects": ["**/*.css"]` 는 라이브러리 소비자를 위한 값이다. 데모 파일까지
부수 효과가 없다고 읽히면 데모 빌드가 비어 버리므로 `demo/package.json` 이 `"sideEffects": true` 로 덮는다.

## 헤더

`public/_headers` 가 Cloudflare Pages 의 응답 헤더(CSP 등)다. `./dev` 는 이 파일을 쓰지 않으므로 E2E 는
`npm run preview`(`wrangler pages dev dist`)로 띄운 결과를 본다.

## 덩어리

첫 화면은 `index` · `react` · `select`(언어 · 테마 고르기의 Radix Select) · 뷰어 셸과 문구를 받는다. three ·
pdf.js · CodeMirror · hyparquet · occt-import-js 는 그 뷰어를 열 때 받는다(`dist/index.html` 의 `modulepreload`
에 없다). `package.json` 의 `config.demoChunks` 는 Radix Select 와 그 위치 계산(`@radix-ui/react-popper` ·
`@floating-ui`)을 한 덩어리로 뗀다. 조각 크기 한도는 기본값(500 kB)이다. 가장 큰 조각은 pdf.js(약 430 kB)다.
