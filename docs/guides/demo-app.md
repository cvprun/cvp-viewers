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

탭 아이콘(`public/favicon.svg`)은 app.cvp.run 의 `favicon.svg` 에 이 라이브러리의 배지(주황색 바탕의 눈)를
얹은 것이다. 배지의 색과 그림은 `cvp-*` 라이브러리마다 달라 데모를 여럿 열어도 탭에서 구분된다.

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

## 견본

빈 화면의 "견본으로 해 보기" 가 `public/samples/` 의 묶음을 받아 놓은 파일과 같은 길로 넣는다. 묶음의 첫 마디가
폴더가 된다(`formats/`). 목록은 `demo/intake/samples.ts`, 출처 · 라이선스는 `public/samples/LICENSES.md` 다.
`demo/intake/samples.test.ts` 가 파일이 있고 크기 합이 맞고 `LICENSES.md` 가 그 폴더를 적는지 본다.

| 묶음                        | 내용                                                                                                                                                                             | 만든 곳                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Format tour(`formats/`)     | 형식마다 하나: 글 · 확장자 없는 글 · JSON · CSV · 코드 · 그림 다섯 · VP9 영상 · Opus 소리 · PDF · PLY · 이진 · zip                                                               | `scripts/samples.mjs formats`(CC0)  |
| Images(`images/`)           | 그림 뷰어의 확장자 모두: PNG · APNG(움직임) · 반투명 PNG · JPEG · GIF · WebP · SVG · BMP · AVIF · ICO, 확장자 없는 PNG(스니핑)                                                   | `scripts/samples.mjs images`(CC0)   |
| Video & audio(`media/`)     | 영상 그릇 다섯(mp4 · mov · m4v: H.264+AAC, webm: VP9 · AV1+Opus, ogv: Theora+Vorbis)과 소리 여덟(mp3 · wav · flac · ogg · oga · m4a · aac · weba)                                | `scripts/samples.mjs media`(CC0)    |
| Text & code(`code/`)        | 강조 언어 여덟(tsx · py · html · css · sql · yaml · xml · md)과 강조 없는 글(rs · go · c · java · sh · toml · ini · diff · srt · vtt · 점 파일 · drawio), 확장자 없는 `Makefile` | `scripts/samples.mjs code`(CC0)     |
| Data & documents(`data/`)   | JSON · GeoJSON · JSONL(원문으로 떨어진다) · 따옴표 · 빈 칸 · 줄바꿈이 섞인 CSV · 세미콜론 CSV · TSV · Parquet(형 여덟 · null · 행 묶음 다섯) · 12쪽 PDF · 헥스로 보는 bin · wasm | `scripts/samples.mjs data`(CC0)     |
| 3D models(`models/`)        | 점군(PLY · ASCII PCD · 이진 PCD), 같은 매듭의 메시 일곱(glTF · GLB · OBJ · STL · DAE · 3MF · FBX), CAD(STEP 상자 · IGES 곡면)                                                    | `scripts/samples.mjs models`(CC0)   |
| CVP Pixel(`fonts/`)         | 직접 그린 픽셀 글꼴 하나를 TTF · OTF(CFF) · WOFF · WOFF2 로                                                                                                                      | `scripts/samples.mjs fonts`(CC0)    |
| Archives(`archives/`)       | deflate zip(폴더 계층) · cbz(그림 쪽) · tar · tar.gz · tgz                                                                                                                       | `scripts/samples.mjs archives`(CC0) |
| Large files(`large/`)       | 3 MB 로그(텍스트 뷰어의 "더 읽기") · 10만 행 Parquet(행 묶음 열, 쪽 읽기) · 120쪽 PDF                                                                                            | `scripts/samples.mjs large`(CC0)    |
| UCI Occupancy(`occupancy/`) | Parquet 하나와 라벨(`.cvp.json`, 확장 뷰어로 열린다)                                                                                                                             | cvp-labeling-timeseries 의 견본     |
| glTF Avocado(`avocado/`)    | 그림을 입힌 GLB                                                                                                                                                                  | `scripts/samples.mjs avocado`       |
| Righteous(`righteous/`)     | TTF 글꼴과 `OFL.txt`                                                                                                                                                             | `scripts/samples.mjs righteous`     |

`scripts/samples.mjs` 는 ffmpeg 와 python3(fontTools · brotli, 글꼴을 그리는 `scripts/sample-font.py`)가 있어야
하고 공개 자료는 커밋으로 고정한 주소에서 받는다. 결과를 커밋한다(빌드 · CI 는 부르지 않는다). 묶음의 미리보기
그림은 CVP Pixel 글꼴로 쓰므로 `fonts` 가 먼저 돈다. 메시 · 점군 · CAD · TAR · wasm 은 `src/test/sample-files.ts`
가 만들고 `src/test/sample-files.test.ts` 가 three 로더 · 아카이브 읽기로 되읽는다.

ogv(Theora)는 Chromium 이 Theora 를 빼서 Chrome · Edge 에서는 재생되지 않는다(Firefox 는 연다). 실제 ogv 가 담는
코덱이라 그대로 둔다.

## E2E

`e2e-tests/viewers.spec.ts` 가 `npm run preview`(`wrangler pages dev dist`, `public/_headers` 의 CSP)로 띄운 데모에서
아래를 본다. 모든 시험이 끝에 콘솔 오류 · 경고 · 페이지 오류 · CSP 위반 0 을 본다(`e2e-tests/fixtures.ts`, 헤드리스
GL 의 "GPU stall" 알림만 거른다). 준비물은 `e2e-tests/files/make.mjs` 가 만든 것을 커밋해 두고, 글꼴은 견본의
Righteous 를 쓴다.

| #   | 시나리오                                                                      |
| --- | ----------------------------------------------------------------------------- |
| 1   | 빈 화면의 안내와 견본 카드                                                    |
| 2   | 파일 여럿 놓기 → 목록 → 그림을 열고 화살표로 다음 파일                        |
| 3   | 코드 강조(언어 표시) · JSON 트리(펼치기) · CSV 표                             |
| 4   | Parquet: 첫 쪽과 열 이름, 아래로 넘기면 다음 쪽                               |
| 5   | PDF: 워커로 그린 첫 쪽 캔버스                                                 |
| 6   | PLY 점 수 · 그림을 박은 GLB 의 정점 수 · STEP(wasm)의 정점 수                 |
| 7   | 글꼴: 미리보기 글이 그 글꼴로 그려진다(`document.fonts.check`)                |
| 8   | VP9 영상 · Opus 소리의 메타데이터                                             |
| 9   | 모르는 이진 → 헥스. 확장자 없는 글(스니핑으로 텍스트)을 메뉴에서 헥스로       |
| 10  | `.json` 을 텍스트로 바꿔 기본 뷰어로 정한 뒤 다른 `.json` 이 텍스트로 열린다  |
| 11  | 폴더 고르기(`webkitdirectory`) → 계층을 따라 들어가고 나온다                  |
| 12  | zip 안의 폴더로 들어가 파일을 열고 내려받은 내용이 원본과 같다                |
| 13  | `.cvp.json` 이 데모가 더한 뷰어로 열린다                                      |
| 14  | 견본 묶음을 고르면 그 폴더가 생기고, 안의 zip 으로 들어간다                   |
| 15  | 뷰어 메뉴에서 `Escape` 는 메뉴만 닫는다. 메뉴를 키보드로 열어 화살표로 고른다 |
| 16  | Parquet 의 "파일 정보" 팝오버에서 `Escape` 는 팝오버만 닫는다                 |

`e2e-tests/samples.spec.ts` 는 종류별 견본 묶음마다 시험 하나로, 묶음을 고르고 안의 파일을 모두 열어 뷰어가 끝까지
그렸는지 본다: 그림은 풀린 크기, 영상은 첫 프레임 · 소리는 길이, 3D 는 정점 · 점 수, 글꼴은 그 글꼴로 그린 미리보기,
표 · Parquet 는 머리와 칸, PDF 는 캔버스, 글은 CodeMirror, 이진은 헥스. 몇 파일은 기능을 더 본다(따옴표 · 세미콜론
CSV, Parquet 의 형, 강조 언어 이름). 아카이브 묶음은 다섯 아카이브에 들어가 안의 파일을 열고, 큰 파일 묶음은 로그의
"더 읽기" 를 누른다. Theora(`theora-vorbis.ogv`)는 Chromium 이 풀지 못해 뷰어가 열리는 것만 본다.

창에 끌어다 놓기는 페이지 안에서 만든 `DataTransfer` 로 보낸다(`e2e-tests/files.ts` 의 `dropFiles`). 이 방법으로는
폴더 항목을 만들 수 없어 폴더는 "폴더 추가" 의 입력에 `setInputFiles` 로 넣는다. 놓은 폴더를 읽는 길
(`webkitGetAsEntry`)은 단위 시험(`demo/chrome/files.test.ts`)이 본다. WebGL 은 헤드리스 Chromium 의 소프트웨어
렌더러(SwiftShader)로 따로 인자 없이 그려진다.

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

`public/404.html` 이 있으면 Pages 는 없는 주소에 404 와 그 쪽을 준다. 없으면 SPA 로 보고 200 과 `index.html` 을
주는데, 데모는 주소로 화면을 나누지 않으므로 그 대체가 쓸모없고 빠진 견본(`fetchSampleSet` 의 `response.ok` 를
지난다)이나 지난 배포의 조각을 HTML 로 바꿔 숨긴다. `e2e-tests/smoke.spec.ts` 가 없는 견본 주소의 404 를 본다.

Cloudflare Pages 는 저장소를 받아 빌드하므로 git 이 무시하는 파일은 로컬 `dist/` 에 있어도 배포에 없다.
`.gitignore` 의 `*.log` · `*.tgz` 에 걸리는 견본이 있어 `!/public/samples/**` 로 풀었고,
`demo/intake/samples.test.ts` 가 `public/` 아래에 무시되는 파일이 없는지 본다. Pages 의 제한(파일 2만 개, 한 파일
25 MiB, `_headers` 규칙 100 개 · 한 줄 2,000 자) 안이다. 가장 큰 파일은 occt-import-js 의 wasm(약 7.3 MiB)이다.
`public/samples/code/index.html` 은 Pages 가 `/samples/code/` 로 308 넘기지만 `fetch` 가 따라가므로 그대로 둔다.

## 덩어리

첫 화면은 `index` · `react` · `select`(언어 · 테마 고르기의 Radix Select) · 뷰어 셸과 문구를 받는다. three ·
pdf.js · CodeMirror · hyparquet · occt-import-js 는 그 뷰어를 열 때 받는다(`dist/index.html` 의 `modulepreload`
에 없다). `package.json` 의 `config.demoChunks` 는 Radix Select 와 그 위치 계산(`@radix-ui/react-popper` ·
`@floating-ui`)을 한 덩어리로 뗀다. 조각 크기 한도는 기본값(500 kB)이다. 가장 큰 조각은 pdf.js(약 430 kB)다.
