# cvp-viewers

[English](README.md)

React 용 읽기 전용 파일 뷰어 [`@cvprun/viewers`](https://www.npmjs.com/package/@cvprun/viewers)와, 그것으로 만든
서버 없는 데모 앱이다. 데모에 파일 · 폴더 · zip 을 끌어다 놓으면 브라우저 안에서 미리 본다. 파일은 기기 밖으로
나가지 않는다.

> 만드는 중이다. 지원 형식 · 사용법은 라이브러리를 옮긴 뒤 채운다.

## 데모 앱

```sh
./npm ci
./dev            # http://localhost:48944
```

## 스크립트

| 스크립트                | 내용                                                        |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | 데모 앱 개발 서버(포트 48944)                               |
| `npm run build`         | 타입 검사와 데모 앱 빌드(`dist/`)                           |
| `npm run build:lib`     | 라이브러리 빌드(`dist-lib/`: ESM · 타입 선언 · CSS)         |
| `npm run preview`       | `dist/` 를 `wrangler pages dev` 로 띄운다(배포와 같은 헤더) |
| `npm test`              | 단위 시험(Vitest)                                           |
| `npm run e2e`           | `dist/` 의 E2E 시험(Playwright, Chromium)                   |
| `npm run pack:check`    | 라이브러리를 빌드하고 npm 패키지를 점검한다                 |
| `npm run storybook:dev` | 라이브러리 부품의 Storybook(포트 6034)                      |
| `./check-all.sh`        | 위 전부를 CI 와 같은 순서로                                 |

`./node` · `./npm` · `./npx` 래퍼는 처음 쓸 때 고정한 Node.js 버전(`.node-version`)을 저장소 안에 설치한다.

## 라이선스

[MIT](LICENSE).
