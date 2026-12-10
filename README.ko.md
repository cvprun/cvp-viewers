# cvp-viewers

[English](README.md)

React 용 읽기 전용 파일 뷰어 [`@cvprun/viewers`](https://www.npmjs.com/package/@cvprun/viewers)와, 그것으로 만든
서버 없는 데모 앱이다. 데모에 파일 · 폴더 · zip 을 끌어다 놓으면 브라우저 안에서 미리 본다. 파일은 기기 밖으로
나가지 않는다.

## 형식

| 뷰어        | 파일                                                                           |
| ----------- | ------------------------------------------------------------------------------ |
| 그림        | png · jpg · gif · webp · svg · bmp · avif · ico                                |
| 영상 · 소리 | mp4 · webm · ogv · mov · m4v / mp3 · wav · ogg · oga · m4a · flac · aac · weba |
| 글 · 코드   | 확장자 79 가지. CodeMirror 로 강조한다. 큰 파일은 2 MB 씩 읽는다               |
| JSON · CSV  | json · geojson · jsonl 은 트리로, csv · tsv 는 표로                            |
| Parquet     | 스키마와 행. 화면에 보이는 행 묶음만 읽는다                                    |
| PDF         | pdf.js(워커)                                                                   |
| 글꼴        | ttf · otf · woff · woff2                                                       |
| 3D          | 점군(ply · pcd) · 모델(glb · gltf · obj · stl · fbx · dae · 3mf · step · iges) |
| 헥스        | 확장자가 없는 파일과 이진 자료(bin · dat · exe · wasm …)                       |
| 아카이브    | zip · cbz · tar · tgz. 목차만 읽어 안을 폴더처럼 다닌다                        |

뷰어는 확장자 · 선언된 타입 · (주면) 파일의 앞 바이트로 고른다. 뷰어 메뉴로 후보를 바꾸고, 그 종류의 기본 뷰어로
정할 수 있다. host 가 뷰어를 더할 수 있다.

## 데모 앱

```sh
./npm ci
./dev            # http://localhost:48944
```

- **파일**: 창 어디에나 파일 · 폴더 · zip 을 놓거나 **파일 추가** · **폴더 추가** 를 쓴다. 폴더와 zip 은 폴더처럼
  열린다. 파일을 누르면 보고, 화살표 키로 다음 파일로 간다
- **견본**: 아무것도 없을 때 묶음을 고른다. 형식 둘러보기(형식마다 하나) · 위 표의 모든 확장자와 기능을 종류마다
  모은 직접 만든 묶음 여덟(그림 · 영상과 소리 · 글과 코드 · 데이터와 문서 · 3D · 글꼴 · 아카이브 · 큰 파일) · UCI
  Parquet 표와 CVP 매니페스트 · glTF Avocado · Righteous 글꼴
- **메모리에만**: 모두 이 탭에만 있다. 새로 고치면 파일과 기본 뷰어 지정이 사라진다
- **확장 뷰어**: `.cvp.json` 매니페스트는 데모가 `extraViewers` 로 더한 요약 뷰어로 열린다([`demo/viewers/`](demo/viewers/))

## 라이브러리

```sh
npm i @cvprun/viewers react react-dom i18next react-i18next sonner
```

쓰는 법(셸 · 문구 등록 · 확장 뷰어 · CSS · core 만 쓰기)은 [API](docs/guides/api.md), 소스와 아카이브는
[파일 소스](docs/guides/file-source.md) 를 본다. 영어 README 에 가장 작은 예가 있다.

- **React 없이**: `@cvprun/viewers/core` 는 파일 소스 · 아카이브 · Parquet 읽기 · 뷰어 레지스트리를 React · DOM 없이
  낸다(Worker · CLI · 서버)
- **뷰어 더하기**: `extraViewers` 에 매칭 규칙과 늦게 받는 pane 컴포넌트를 준다
- **소스 더하기**: 서버의 파일은 `FileSource`(`read` · `readAll` · `url`)를 구현해 보인다

CSS 는 Tailwind 를 쓰지 않으면 `@cvprun/viewers/style.css` 를, Tailwind v4 를 쓰면 자기 CSS 에서
`@cvprun/viewers/theme.css` 와 `@source "../node_modules/@cvprun/viewers/dist-lib";` 를 가져온다. 다크 모드는
`<html class="dark">` 를 따른다. PDF 와 STEP · IGES 뷰어는 워커와 WebAssembly 를 번들러(Vite)의 자산으로 받는다.
host 의 CSP 에 `worker-src 'self'` · `'wasm-unsafe-eval'`, STEP · IGES 에는 `'unsafe-eval'` 이 있어야 한다
([게시](docs/guides/publishing.md)).

## 저장소 구성

| 경로           | 내용                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | npm 라이브러리. `npm run build:lib` 가 `dist-lib/` 로 빌드한다                                                                                                                    |
| `demo/`        | 데모 앱. `npm run build` 가 `dist/` 로 빌드한다                                                                                                                                   |
| `e2e-tests/`   | 빌드한 데모 앱의 Playwright 시험(`files/` 가 준비물)                                                                                                                              |
| `docs/guides/` | [API](docs/guides/api.md) · [파일 소스](docs/guides/file-source.md) · [데모 앱](docs/guides/demo-app.md) · [게시](docs/guides/publishing.md) · [이식 기준](docs/guides/origin.md) |

## 스크립트

| 스크립트                | 내용                                                         |
| ----------------------- | ------------------------------------------------------------ |
| `npm run dev`           | 데모 앱 개발 서버(포트 48944)                                |
| `npm run build`         | 타입 검사와 데모 앱 빌드(`dist/`)                            |
| `npm run build:lib`     | 라이브러리 빌드(`dist-lib/`: ESM · 타입 선언 · CSS)          |
| `npm run preview`       | `dist/` 를 `wrangler pages dev` 로 띄운다(배포와 같은 헤더)  |
| `npm test`              | 단위 시험(Vitest)                                            |
| `npm run e2e`           | `dist/` 의 E2E 시험(Playwright, Chromium)                    |
| `npm run pack:check`    | 라이브러리를 빌드하고 npm 패키지를 브라우저에서까지 점검한다 |
| `npm run storybook:dev` | 라이브러리 부품의 Storybook(포트 6034)                       |
| `./check-all.sh`        | 위 전부를 CI 와 같은 순서로                                  |

`./node` · `./npm` · `./npx` 래퍼는 처음 쓸 때 고정한 Node.js 버전(`.node-version`)을 저장소 안에 설치한다.

## 데모 앱 배포

데모 앱은 정적 사이트다. Cloudflare Pages 에서 `React (Vite)` 프리셋으로 이 저장소를 잇는다. 빌드 명령은
`npm run build`, 출력 폴더는 `dist`, Node.js 버전은 `.node-version` 이다. 응답 헤더(CSP 등)는 `public/_headers` 가
정한다. `public/404.html` 이 SPA 대체를 꺼서 없는 주소는 앱 대신 404 를 받는다. Pages 는 저장소에서 빌드하므로
`public/` 의 파일은 모두 커밋되어야 한다(git 이 무시하는 파일이 있으면 시험이 실패한다).

## 게시

`package.json` 의 `version` 과 같은 태그(`0.1.0` 처럼 `v` 없이)를 밀면 `.github/workflows/publish.yml` 이 모두 점검하고 Trusted
Publishing 으로 npm 에 낸다. [게시](docs/guides/publishing.md) 를 본다.

## 라이선스

[MIT](LICENSE). 의존성은 자기 라이선스를 따른다. STEP · IGES 를 읽는 `occt-import-js`(그 파일을 열 때만 받는다)는
LGPL-2.1 이고, 고치지 않은 npm 의존성으로 쓰며 이 패키지에 묶지 않는다. `public/samples/` 의 견본은 원본의
라이선스를 따른다([public/samples/LICENSES.md](public/samples/LICENSES.md)).
