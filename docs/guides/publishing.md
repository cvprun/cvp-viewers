# 게시

## 빌드

`npm run build:lib`(`scripts/build-lib.mjs`)가 `dist-lib/` 를 만든다.

1. JS: vite lib 모드(`vite.lib.config.ts`). 진입점은 `package.json` 의 `exports` 를 따르고(`"./x"` → `src/x.ts`),
   `dependencies` · `peerDependencies` 는 묶지 않는다. 형식별 pane 은 `dist-lib/chunks/` 에 따로 떨어져 그 뷰어를
   열 때만 받는다
2. 타입 선언: `tsc -p tsconfig.lib.json`. 선언 파일의 `@/…` 별칭을 상대 경로로 바꾸고 Node ESM 이 읽도록 `.js`
   확장자(폴더면 `/index.js`)를 붙인다
3. CSS: `style.css`(Tailwind CLI 로 컴파일, Tailwind 를 쓰지 않는 소비자용) · `theme.css`(Tailwind v4 원본,
   Tailwind 를 쓰는 소비자가 자기 CSS 에서 가져온다)

## 점검

`npm run pack:check`(`scripts/pack-check.mjs`)는 라이브러리를 새로 빌드한 뒤 아래를 본다.

| 단계         | 내용                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| publint      | `--strict`. 경고도 실패다                                                                                  |
| attw         | `--profile esm-only`. CSS · `package.json` 진입점은 뺀다                                                   |
| tarball 목록 | `dist-lib/**` · `package.json` · `README*.md` · `LICENSE` 만 있다                                          |
| 가져오기     | `dist-lib` 의 JS 가 가져오는 패키지가 모두 `dependencies` · `peerDependencies` 에 있다. `node:` 는 안 된다 |
| 스모크       | tarball 을 최소 프로젝트에 풀어 `tsc` 와 `vite build`(React 플러그인)를 경고 없이 돌린다                   |
| 브라우저     | `scripts/pack-smoke-browser.mjs`: 아래 "워커 · wasm" 을 헤드리스 Chromium 에서 확인한다                    |

스모크의 조각 크기 한도는 `package.json` 의 `config.smokeChunkSizeWarningLimit`(1000 kB)다. 소비자 빌드에서 가장 큰
조각은 three(약 900 kB)이고 pdf.js(약 420 kB) · CodeMirror(약 340 kB)가 뒤를 잇는다. 모두 그 뷰어를 열 때만 받는다.
소비자도 `build.chunkSizeWarningLimit` 을 그만큼 둔다.

## 워커 · wasm

뷰어는 pdf.js 의 워커와 STEP · IGES 를 읽는 occt-import-js(WebAssembly)를 쓴다. 셋 모두 `?url` 로 가져와 라이브러리
빌드가 묶지 않고, 소비자의 Vite 가 자산으로 낸다.

| 자리                   | 가져오기                                                | 쓰는 곳          |
| ---------------------- | ------------------------------------------------------- | ---------------- |
| pdf.js 워커            | `import('pdfjs-dist/build/pdf.worker.min.mjs?url')`     | `PdfPane`        |
| occt-import-js 의 글루 | `import('occt-import-js/dist/occt-import-js.js?url')`   | `lib/cad-loader` |
| occt-import-js 의 wasm | `import('occt-import-js/dist/occt-import-js.wasm?url')` | `lib/cad-loader` |

처음 판(files.cvp.run 의 것)은 둘이 달랐다.

- pdf.js 워커를 `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)` 로 가리켰다. 라이브러리 빌드가
  이 줄을 풀어 워커 전체를 `data:` 주소로 박아 넣었다 — 조각이 1 MB 넘게 커지고, `data:` 워커는 CSP
  `worker-src 'self' blob:` 가 막는다
- occt-import-js 의 글루를 `import('occt-import-js')` 로 가져왔다. 소비자의 번들러가 그 안의 Node 갈래
  (`require('fs' | 'path' | 'crypto')`)를 읽고 "externalized for browser compatibility" 경고를 냈다. 앱은 Vite
  플러그인으로 그 모듈을 빈 모듈로 바꿨지만 라이브러리는 소비자마다 플러그인을 두게 할 수 없다. 그래서 글루를
  `?url` 자산으로 받아 일반 `<script>` 로 붙이고, 글루가 낸 전역 `occtimportjs` 를 쓴다

소비자 번들러는 Vite 다(`?url` 을 읽는다). 다른 번들러는 확인하지 않았다.

브라우저 스모크는 tarball 을 설치한 폴더에서 `ViewerShell` 로 PDF · STEP · PLY 를 차례로 여는 페이지를 빌드하고
데모 앱과 같은 CSP 로 띄운다. PDF 는 첫 쪽 캔버스에 그림이 있는지, STEP 은 정점 수가, PLY 는 점 수가 보이는지 본다.
응답 오류 · 콘솔 오류 · 페이지 오류 · CSP 위반 · 워커의 `error` 가 0 이어야 한다. 준비물은
`src/test/sample-files.ts` 로 그때 만든다.

## CSP

host 의 CSP 에 아래가 있어야 그 뷰어가 돈다. 데모 앱의 `public/_headers` 가 예다.

| 지시어                                          | 까닭                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `script-src 'wasm-unsafe-eval'`                 | occt-import-js(STEP · IGES)의 WebAssembly                                                  |
| `script-src 'unsafe-eval'`                      | occt-import-js 의 글루(Emscripten embind)가 시작할 때 함수를 글자로 만든다(`new Function`) |
| `worker-src 'self'`                             | pdf.js 워커(같은 출처의 자산)                                                              |
| `img-src` · `media-src` · `font-src` 의 `blob:` | 셸이 파일을 Blob 주소로 그림 · 영상 · 소리 · 글꼴에 넘긴다                                 |
| `connect-src blob:`                             | pdf.js 가 Blob 주소를 Range 로 읽는다 · three 의 텍스처 읽기                               |

`'unsafe-eval'` 이 없으면 STEP · IGES 파일을 열 때 3D 모델 뷰어가 불러오지 못했다는 오류(CSP 위반 문구)를 보인다.
다른 뷰어는 영향이 없다. occt-import-js 를 embind 의 동적 실행 없이(`-sDYNAMIC_EXECUTION=0`) 다시 빌드하면 없앨 수 있지만 이
라이브러리는 npm 의 빌드를 그대로 쓴다.

## 의존성

`@radix-ui/*` 는 한꺼번에 올린다(`./npm update` 뒤에 `package.json` 의 `@radix-ui/*` 를 `devDependencies` 의 것까지
모두 적는다). Radix 는 열린 층(대화상자 · 메뉴 · 팝오버 · 툴팁)과 포커스 가두기를 모듈 전역 목록으로 세고, 패키지마다
내부 패키지(`react-dismissable-layer` · `react-focus-scope` · `react-focus-guards`)를 정확한 버전으로 가리킨다. 일부만
올리면 올린 쪽과 남은 쪽이 서로 다른 내부 버전을 요구해 npm 이 사본을 패키지마다 따로 설치하고, 목록이 사본 수만큼
갈린다. 그러면 뷰어 대화상자와 그 안의 층이 서로를 보지 못해 아래처럼 어긋난다.

- 뷰어 메뉴나 Parquet 의 "파일 정보" 팝오버에서 누른 `Escape` 가 뷰어까지 닫는다. 사본마다 자기가 맨 위 층이라고
  본다
- 뷰어 메뉴를 키보드로 열어도 포커스가 메뉴로 가지 않아 화살표 키로 항목을 고를 수 없다. 뷰어의 포커스 가두기가
  메뉴를 모르고 포커스를 되가져온다

`src/dependencies.test.ts` 가 잠금 파일에서 `@radix-ui/*` 가 패키지마다 한 벌인지 본다. 증상은
`src/components/ViewerShell.test.tsx` 의 "ViewerShell layers" 와 E2E(`e2e-tests/viewers.spec.ts` 의 15 · 16)가 본다.

소비자의 설치 트리도 같다. `@radix-ui/*` 는 의존(`dependencies`)이라 따로 설치하지 않아도 되지만, 앱도 Radix 를 쓰면
내부 패키지가 한 벌인지 본다(`npm ls @radix-ui/react-dismissable-layer`). 여러 벌이면 위 증상이 앱에서 난다. 앱의
`@radix-ui/*` 를 한꺼번에 올려 맞춘다.

## 게시

1. `package.json` 의 `version` 을 올리고 커밋한다
2. 같은 이름의 태그를 민다: `git tag 0.1.0 && git push origin 0.1.0`(`v` 를 붙이지 않는다)
3. `.github/workflows/publish.yml` 이 태그와 `version` 이 같은지 보고, CI 와 같은 점검을 돈 뒤 `npm publish` 한다

인증은 npm 의 Trusted Publishing(OIDC)이다. 저장소에 npm 토큰 비밀을 두지 않는다. npm 의 패키지 설정에서 이 저장소와
`publish.yml` 을 Trusted Publisher 로 등록해야 한다. 패키지가 아직 없어 등록할 수 없으면 첫 버전만 로컬에서
`npm publish --access public` 으로 내고 등록한 뒤 다음 버전부터 태그로 낸다. `publishConfig.provenance` 가 켜져 있어
워크플로가 낸 버전에는 출처 증명이 붙는다.
