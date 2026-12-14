# 이식 기준

이 저장소의 라이브러리(`src/`)는 [files.cvp.run](https://files.cvp.run) 의 파일 뷰어를 옮겨 온 것이다. 그쪽과
차이를 따질 때 아래 기준을 쓴다.

| 항목      | 값                                                |
| --------- | ------------------------------------------------- |
| 기준 커밋 | files.cvp.run `c7b1b7e`(2026-12-07)               |
| 뼈대      | cvp-labeling-timeseries `b22c100`                 |
| 3D 뼈대   | cvp-labeling-3d `146f482`(wasm · 브라우저 스모크) |

## 경로 대응

files 의 경로는 `src/react-app/` 아래다. 옮기며 상대 경로 가져오기를 `@/…` 로 바꿨다.

| files                                                                              | 이 저장소                                                  |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `lib/file-source/{types,blob-source,memory-source,chunked-reader,sniff,index}.ts`  | `src/lib/file-source/`                                     |
| `lib/archive/*`                                                                    | `src/lib/archive/`                                         |
| `lib/parquet/*`                                                                    | `src/lib/parquet/`                                         |
| `lib/viewers/registry.ts` · `lib/file-preview.ts`                                  | `src/lib/viewers/registry.ts` · `src/lib/file-preview.ts`  |
| `components/viewers/*`(셸 · `ImageViewer` · `VideoPlayer` · 3D 뷰어)               | `src/components/`                                          |
| `components/viewers/panes/*`                                                       | `src/components/panes/`                                    |
| `components/viewers/__tests__/{fake-source,virtual-layout}.ts`                     | `src/test/`                                                |
| `components/storage/FileIcon.tsx`                                                  | `src/components/FileIcon.tsx`                              |
| `components/ui/*` · `components/feedback/{Hint,ShimmerBlock}.tsx` · `lib/utils.ts` | `src/ui/`(`cn` 은 `src/ui/cn.ts`)                          |
| `hooks/{useSourceText,useIsDarkTheme}.ts`                                          | `src/hooks/`                                               |
| `lib/{code-languages,format,errors,cad-loader}.ts`                                 | `src/lib/`                                                 |
| `constants/fileBrowserKeys.ts`                                                     | `src/constants/viewer-keys.ts`                             |
| `i18n/locales/{ko,en}/common.json` 의 쓰는 키                                      | `src/i18n/locales/{ko,en}.json`(네임스페이스 `cvpViewers`) |

## 옮기며 바꾼 것

### 파일 소스

- `DownloadProgress` 를 `lib/storage.ts` 에서 가져오지 않고 `types.ts` 에 직접 둔다(모양은 같다)
- `index.ts` 가 `storage-object-source` · `source-url`(files 의 저장소 API 에 묶인 소스)을 내보내지 않는다. 두 파일은
  옮기지 않았다. 대신 `SourceStats` 타입을 내보낸다

### 레지스트리

- `lucide-react` 아이콘과 `ViewerDef.icon` 을 걷어 냈다. 레지스트리는 React 없는 모듈이다(`@cvprun/viewers/core`).
  아이콘은 `src/components/viewer-icons.ts` 가 id 로 찾는다
- 내장 목록에서 `markdown` · `drawio` 와 편집 뷰어(`app:hwp-editor` · `app:draw-editor` · `app:image-editor` ·
  `app:json-formatter` · `app:code-editor` · `app:hex-editor`)를 뺐다. `.md` 는 원래 텍스트 목록에 있어 텍스트로 열리고,
  `.drawio` · `.dio` 는 텍스트 목록에 더해 텍스트로 열린다. 문서 묶음(`EXTENSION_GROUPS`)에서 열 뷰어가 없는 `hwp` 를 뺐다
- `ViewerMode` · `viewerMode()` · `ViewerDef.mode` · `ViewerDef.appKey` 를 걷어 냈다. `pickInitialViewer` 는 "동점이면
  보기 뷰어" 규칙이 없어져, 사용자의 기본 지정이 후보에 있으면 그것, 아니면 첫 후보다
- `ViewerId` 를 `BuiltinViewerId | (string & {})` 로 넓혔다(내장 id 의 유니온은 `BuiltinViewerId`)
- 확장 지점: `resolveViewers(ctx, prefs, {extra})` · `getViewer(id, {extra})`. 같은 id 는 내장 뷰어를 바꾸고(내장의
  등록 순서 자리를 쓴다), 새 id 는 같은 점수의 내장 뷰어보다 앞에 온다. `pickInitialViewer` · `pickPreferredViewer` 는
  후보(`defs`)와 id 만 다루므로 `extra` 가 필요 없다 — `resolveViewers` 가 낸 후보에 확장이 들어 있으면 사용자의
  기본 지정도 그것을 가리킨다
- `EXTENSION_GROUPS` 의 문구 키(`accountFileAssociations.groups.*`)는 그대로다

### 셸

- 편집 가지를 걷어 냈다: `EditToolbar` · 저장 대화상자 셋(`SaveAsDialog` · `SaveConflictDialog` ·
  `UnsavedChangesDialog`) · `EditorSession` · `EditSlot` · `ViewerPaneProps.editSlot` · prop `editable` · 저장 단축키 ·
  떠나기 확인. 뷰어 메뉴는 "보기" 한 묶음이다
- prop `extraViewers`(`ViewerExtension[]`)를 더했다. 후보 계산 · 메뉴의 이름과 아이콘 · pane 적재가 내장 뷰어와 같은
  길을 탄다. `viewer-components.ts` 의 `hasViewerComponent` · `preloadViewer` · `viewerComponent` 가 확장 목록을 받고,
  모듈 캐시를 로더 함수로 찾는다
- 뷰어 메뉴의 아이콘은 `viewer-icons.ts`(내장 id → `lucide-react` 아이콘, files 레지스트리의 것과 같다)에서 찾는다
- 열릴 때 포커스를 첫 버튼이 아니라 대화상자에 둔다(`onOpenAutoFocus`). 헤더의 버튼은 포커스만 받아도 툴팁을 열어,
  원본처럼 두면 뷰어가 열리자마자 첫 버튼의 툴팁이 나타난다. 툴팁은 대화상자 위의 층이라 첫 `Escape` 를 가져가고,
  뷰어는 두 번째 `Escape` 에 닫힌다

### 화면 부품

- `ui/button.tsx` 에서 `ButtonLink`(`react-router-dom`)를 지웠다
- `useIsDarkTheme` 은 `@/types/theme` 대신 `'dark'` 상수를 둔다. host 의 테마 설정은 모르고 `<html class="dark">` 만 본다
- `lib/errors.ts` 에서 files API 오류(`ApiError`)의 번역 갈래를 뺐다. `lib/format.ts` 는 `formatBytes` ·
  `formatCount` · `formatDuration` 만 둔다
- 문구: `useI18n()`(기본 네임스페이스) 대신 `useViewersI18n()`(네임스페이스 `cvpViewers`)이다. 3D 뷰어는 files 에서
  `react-i18next` 의 `useTranslation()` 을 바로 불렀는데 같은 훅으로 바꿨다. 키는 files 의 것 그대로다.
  `imageViewer.*` · `videoPlayer.*` · `pointCloudViewer.*` · `modelViewer.*` 는 files 의 `common.json` 에 없어(files
  화면에는 키가 그대로 보인다) app.cvp.run 의 `common.json` 에서 문구를 가져왔다

### 무거운 pane

- `lib/code-languages.ts` · `TextPane`: CodeMirror 언어 여덟 개를 정적으로 가져오던 것을 언어마다 동적 `import()` 로
  바꿨다(`LanguageDef.extension` → `load`). files 의 주석은 "쓰는 쪽에서 로딩한다" 였지만 실제로는 모두 묶여 텍스트
  뷰어 조각이 약 700 kB 였다(데모 빌드의 조각 크기 경고). 이제 약 100 kB 이고 그 언어의 파일을 열 때 언어를 받는다.
  받는 동안은 강조 없이 글을 보인다. 코드 편집기 앱의 몫인 `ext` · `sample` 은 뺐다
- `PdfPane`: 워커 주소를 `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)` 대신
  `import('pdfjs-dist/build/pdf.worker.min.mjs?url')` 로 얻는다. 앞의 것은 라이브러리 빌드가 워커를 `data:` 주소로
  박아 넣는다(조각이 1 MB 넘게 커지고, CSP `worker-src 'self' blob:` 가 막는다). 뒤의 것은 `occt-import-js` 의 wasm
  과 같이 묶이지 않고 소비자의 Vite 가 자산으로 낸다(publishing.md "워커 · wasm")
- `lib/cad-loader.ts`: occt-import-js 의 글루를 `import('occt-import-js')` 대신 `?url` 로 받아 일반 `<script>` 로
  붙인다. 앞의 것은 소비자의 번들러가 글루의 Node 갈래를 읽어 경고를 낸다(files 는 Vite 플러그인
  `occtNodeBuiltins` 로 막았다). 그래서 `types/occt-import-js.d.ts`(모듈 선언)는 쓰는 곳이 없어 옮겼다가 지웠다.
  받지 못하면 다음에 다시 시도한다
- `PointCloudViewer`: 재질에 `color: undefined` 를 넘기던 줄을 지웠다(기본값이 같은 흰색이고, three 가 경고한다)
- `ParquetPane`: 날짜 · 시각 칸이 files 사용자 설정(시간대 · 날짜 형식 · 시간 형식)을 따르지 않는다. 브라우저 시간대의
  `YYYY-MM-DD HH:mm:ss(.SSS)` 이고 날짜만 있는 칸은 UTC 날짜다(`lib/datetime.ts`, `Intl.DateTimeFormat`).
  pane 과 시험을 그대로 옮기려고 files 와 같은 모양의 `hooks/useFormatDateTime.ts` 가 이 함수를 낸다

### 시험

- 셸 · pane 시험의 가져오기 경로와 문구 대역(`@/hooks/useI18n` → `@/i18n/useViewersI18n`, 3D 뷰어는
  `react-i18next` → `@/i18n/useViewersI18n`)을 바꿨다. 단언은 고치지 않았다. `ViewerShell.edit.test.tsx` 는 옮기지
  않았다
- `TextPane.test.tsx` 의 `@/hooks/useTheme` 대역을 지웠다(가져오는 곳이 없다)
- `lib/errors.test.ts` 에서 `ApiError` 시험 2 건을 뺐다
- 스토리가 걸던 바깥 견본(picsum · googleapis · wikimedia · GitHub 의 pdf.js 견본)을 `src/test/story-media.ts` 가 그
  자리에서 만드는 그림 · 소리 · 영상으로 바꿨다
- `registry.test.ts`: 편집 · 앱 뷰어의 시험(`application viewers` 5 · `viewerMode` 1 · `editor candidates` 7 ·
  `pickInitialViewer` 의 모드 시험 4)을 뺐다. 마크다운을 보는 시험은 "텍스트로 연다" 로 바꾸고 `.drawio` 를 더했다.
  `removed application viewers`(2) · 모드 없는 `pickInitialViewer`(3) · `extra viewers`(5)를 새로 썼다. `ids()` 가
  보기 뷰어만 거르던 줄을 지웠다(내장 목록이 모두 보기다). 61 건 → 55 건

## 사본 사이의 차이

같은 모듈의 사본이 labeling.cvp.run(`src/react-app/lib/{viewers,archive,file-source}`, 비교한 때 `e30cf01`)에 있다.

| 파일                                                                                                             | 차이                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `viewers/registry.ts` · `registry.test.ts` · `file-preview.ts` · `archive/` 의 나머지 · `file-source/` 의 나머지 | 글자까지 같다                                                                                                  |
| `archive/entry-source.ts` · `gzip.test.ts` · `__tests__/zip-fixture.ts`                                          | labeling 에 주석 한 줄("TypeScript 6 의 스트림 · Blob 은 ArrayBuffer 위의 뷰만 받는다")이 더 있다. 코드는 같다 |
| `file-source/types.ts`                                                                                           | labeling 은 `DownloadProgress` 를 직접 두고(이 저장소와 같은 방식), `SourceUrl.mode` 에 `proxy` 가 없다        |
| `file-source/index.ts`                                                                                           | labeling 에는 `storage-object-source` · `source-url` 이 없다                                                   |

labeling 에만 있는 코드 수정은 없다. `SourceUrl.mode` 의 `proxy` 는 files 판을 따라 남긴다 — host 가 같은 출처의 Range
주소를 그대로 물리는 소스를 쓸 수 있다.

collectors.cvp.run(`src/react-app/components/viewers/`, 비교한 때 `9acd7a3`)에도 `PointCloudViewer.tsx` 와
`panes/JsonNode.tsx` 의 사본이 있다.

| 파일                   | 차이                                                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `panes/JsonNode.tsx`   | 글자까지 같다                                                                                                                                                                                                                           |
| `PointCloudViewer.tsx` | collectors 는 `import('three')` 대신 쓰는 클래스만 다시 내는 `@/lib/three/points` 를 불러 조각을 줄인다. 불러오기가 끝났는지를 files 는 데이터와 파일 이름으로, collectors 는 데이터로만 본다. 빈 화면 · 불러오는 중 문구의 키가 다르다 |

collectors 에만 있는 수정은 three 의 조각 줄이기다. 이 저장소는 아직 넣지 않았다 — `ModelViewer` 가 `three` 를 통째로
부르므로 점군 뷰어만 줄여서는 소비자의 조각이 작아지지 않는다. 두 뷰어를 함께 줄이는 일은 뒤로 미룬다.
