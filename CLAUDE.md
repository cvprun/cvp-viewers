# CLAUDE.md

cvp-viewers: 읽기 전용 파일 뷰어 npm 라이브러리(`@cvprun/viewers`, `src/`)와 서버 없는 데모 앱(`demo/`). 공개
저장소다. 구조와 스크립트는 [README](README.ko.md) 를 본다.

## 명령어

`node`, `npm`, `npx` 대신 `./node`, `./npm`, `./npx` 를 쓴다(저장소 안의 Node 24).

"모두 통과" 는 `./check-all.sh` 의 모든 단계(format · lint · build · pack · storybook · test · e2e) 통과를 뜻한다.
시험 출력에 콘솔 블록(`stderr |` · `stdout |`)이 있으면 실패로 본다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`).

`@radix-ui/*` 는 한꺼번에 올린다. 일부만 올리면 내부 패키지가 여러 벌 설치되어 뷰어 대화상자와 그 안의 메뉴 ·
팝오버가 어긋난다(`src/dependencies.test.ts` 가 잠금 파일을 본다. [게시](docs/guides/publishing.md) 의 "의존성").

## 두 결과물

| 결과물     | 명령                | 폴더        | 쓰는 곳                                                                      |
| ---------- | ------------------- | ----------- | ---------------------------------------------------------------------------- |
| 데모 앱    | `npm run build`     | `dist/`     | Cloudflare Pages(`React (Vite)` 프리셋)                                      |
| 라이브러리 | `npm run build:lib` | `dist-lib/` | npm(버전 태그 `0.1.0` → `.github/workflows/publish.yml`, Trusted Publishing) |

## 경계

- `src/`(라이브러리)는 `@/…`(자기 `src/`)와 npm 패키지만 가져온다. 상대 경로 · `~/…` · 자기 패키지 이름은 안 된다
- `src/core.ts` 에서 닿는 모듈은 React · `lucide-react` · DOM 의 화면 전역을 쓰지 않는다(Worker · CLI 도 가져온다)
- `demo/`(데모 앱)는 `~/…`(자기 `demo/`) · 자기 패키지 이름(공개 진입점) · npm 패키지만 가져온다
- ESLint 와 `src/boundary.test.ts` 가 지킨다. 자세한 것은 [데모 앱 안내서](docs/guides/demo-app.md)
- 데모 앱의 데이터는 메모리에만 있다. 서버 호출을 더하지 않는다

## 안내서

| 할 일                                      | 볼 것                                   |
| ------------------------------------------ | --------------------------------------- |
| 공개 API(셸 prop · 확장 뷰어 · 문구 · CSS) | [API](docs/guides/api.md)               |
| 파일 소스 · 아카이브                       | [파일 소스](docs/guides/file-source.md) |
| 데모 앱 · 견본 · E2E · 덩어리              | [데모 앱](docs/guides/demo-app.md)      |
| 빌드 · 패키지 점검 · 워커 · wasm · CSP     | [게시](docs/guides/publishing.md)       |
| files.cvp.run 과의 차이                    | [이식 기준](docs/guides/origin.md)      |

## 시험

- 라이브러리 시험은 `src/**/*.test.{ts,tsx}`, 데모 시험은 `demo/**/*.test.{ts,tsx}` 다(vitest 프로젝트 `lib` · `demo`)
- E2E(`e2e-tests/`)는 `dist/` 를 `wrangler pages dev` 로 띄워 돈다. 모든 시험이 콘솔 오류 · 경고 · CSP 위반 0 을 본다
- 준비물 · 견본은 코드로 만든다(`src/test/sample-files.ts` · `e2e-tests/files/make.mjs` · `scripts/samples.mjs`,
  ffmpeg 필요, 견본 글꼴은 `scripts/sample-font.py` 로 python3 · fontTools · brotli 필요). 결과를 커밋한다. 공개
  자료는 라이선스 원문을 읽은 뒤에만 넣고 `public/samples/LICENSES.md` 에 적는다

## 글

- 커밋은 영어 Conventional Commits(제목 50자 이내)
- README.md 는 영어, README.ko.md · CLAUDE.md · docs/ 는 한국어(문어체 `~한다`)
- 공개 저장소다. 비밀 · 개인 이름 · 이메일 · 비공개 저장소의 경로를 넣지 않는다
