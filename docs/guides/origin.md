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

| files                                                                             | 이 저장소                                                 |
| --------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `lib/file-source/{types,blob-source,memory-source,chunked-reader,sniff,index}.ts` | `src/lib/file-source/`                                    |
| `lib/archive/*`                                                                   | `src/lib/archive/`                                        |
| `lib/parquet/*`                                                                   | `src/lib/parquet/`                                        |
| `lib/viewers/registry.ts` · `lib/file-preview.ts`                                 | `src/lib/viewers/registry.ts` · `src/lib/file-preview.ts` |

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

### 시험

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
