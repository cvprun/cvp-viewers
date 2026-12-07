# API

## 진입점

| 진입점                                    | 담은 것                                                                                                     | 쓰는 곳                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------- |
| `@cvprun/viewers`                         | 뷰어 셸(`ViewerShell`) · pane 도우미 · 아이콘 · 문구 묶음. `core` 의 것도 모두 다시 낸다                    | React 화면                |
| `@cvprun/viewers/core`                    | 파일 소스 · 아카이브 · Parquet 읽기 · 종류 판정 · 뷰어 레지스트리. React · 아이콘 · DOM 의 화면 전역이 없다 | Worker · CLI · 화면 둘 다 |
| `@cvprun/viewers/style.css` · `theme.css` | 컴파일한 CSS · Tailwind v4 원본(아래 "CSS")                                                                 | 화면                      |

형식별 pane 은 `dist-lib/chunks/` 에 따로 있고 그 뷰어를 열 때 받는다. three · pdf.js · CodeMirror · hyparquet ·
occt-import-js 도 그때 받는다.

설치(React 19, i18next, sonner 는 host 가 가진다):

```sh
npm i @cvprun/viewers react react-dom i18next react-i18next sonner
```

## 뷰어 셸

`ViewerShell` 은 파일 하나를 대화상자로 연다. 파일의 종류로 뷰어 후보를 고르고, 헤더의 뷰어 메뉴로 바꾼다. `items`
를 주면 화살표 · Page Up/Down · Space · Home · End 와 아래 목록 띠로 형제 파일을 오간다.

```tsx
import {useState} from 'react';

import {ViewerShell, createBlobSource, type FileSource} from '@cvprun/viewers';

export function Preview({files}: {files: File[]}) {
  // 소스는 파일마다 한 번 만든다(렌더마다 만들면 뷰어가 처음부터 다시 읽는다).
  const [items] = useState<FileSource[]>(() =>
    files.map((file, i) => createBlobSource(file, {id: `file:${i}`, name: file.name}))
  );
  const [index, setIndex] = useState<number | null>(null);
  return (
    <>
      {items.map((item, i) => (
        <button key={item.id} onClick={() => setIndex(i)}>
          {item.name}
        </button>
      ))}
      <ViewerShell
        open={index !== null}
        onOpenChange={open => !open && setIndex(null)}
        source={index === null ? null : items[index]}
        items={items}
        index={index ?? 0}
        onIndexChange={setIndex}
      />
    </>
  );
}
```

| prop                                       | 뜻                                                                                                                                 |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `open` · `onOpenChange`                    | 대화상자를 열고 닫는다                                                                                                             |
| `source`                                   | 볼 파일(`FileSource`, [파일 소스](file-source.md))                                                                                 |
| `items` · `index` · `onIndexChange`        | 형제 파일과 그 안의 자리. `index` 가 -1 이면 형제 이동 UI 를 숨긴다                                                                |
| `typeContext`                              | 종류 판정. 생략하면 이름과 `declaredMime` 으로 만든다(스니핑 없음). 아래 "종류 판정"                                               |
| `preferences` · `onSetDefaultViewer`       | 사용자의 기본 뷰어 규칙(`{matchKind: 'ext' \| 'mime', pattern, viewerId}`)과 "이 종류의 기본 뷰어로 설정". 규칙은 host 가 저장한다 |
| `onDownload`                               | 내려받기 단추. 주지 않으면 숨긴다                                                                                                  |
| `onEnterArchive`                           | "아카이브로 보기" 를 골랐을 때. 아카이브는 대화상자가 아니라 폴더로 들어가는 것이라 host 에 넘긴다. 주지 않으면 그 후보를 뺀다     |
| `onFileInfo` · `infoPanel` · `headerExtra` | 정보 단추 · 오른쪽 정보 패널 · 헤더 왼쪽에 덧붙일 것                                                                               |
| `extraViewers`                             | host 가 더하는 뷰어(아래 "확장 뷰어"). 모듈 상수나 `useMemo` 로 준다                                                               |

열 수 없는 파일(전용 뷰어가 없는 형식 · 암호화된 zip 항목 · 너무 큰 파일)은 셸이 까닭과 내려받기를 안내한다.
`onDownload` 는 host 가 한다(`source.readAll()` 로 받은 바이트를 Blob 으로 저장하면 아카이브 항목도 풀어서 받는다).

### 종류 판정

뷰어는 `FileTypeContext`(`name` · `ext` · `declaredMime` · `sniffedMime` · `size`)로 고른다. 각 뷰어가 점수를 내고
(`SCORE_EXT` 100 · `SCORE_MIME` 80 · `SCORE_MIME_PREFIX` 60 · `SCORE_SNIFF` 40 · `SCORE_FALLBACK` 1), 0 보다 큰 것이
후보다. 사용자 규칙이 후보에 있으면 그것을, 아니면 점수가 가장 높은 것을 연다.

이름이 틀렸거나 없는 파일을 맞게 열려면 앞 바이트를 스니핑해 `typeContext` 로 준다.

```ts
import {
  fileTypeContext,
  getPreviewMime,
  SNIFF_HEAD_BYTES,
  sniffMime,
  type FileSource,
} from '@cvprun/viewers/core';

async function typeContextOf(source: FileSource) {
  const head = await source.read({offset: 0, length: SNIFF_HEAD_BYTES});
  return fileTypeContext(
    source.name,
    getPreviewMime(source.name, source.declaredMime),
    {
      sniffedMime: sniffMime(head),
      size: source.size,
    }
  );
}
```

판정이 끝난 뒤에 `source` 와 `typeContext` 를 함께 준다. 먼저 `source` 만 주면 셸이 이름만으로 고른 뷰어가 잠깐
떴다가 바뀐다. 데모의 `demo/screens/type-context.ts` 가 예다.

## 내장 뷰어

| id                       | 형식                                                                           | 읽기                     |
| ------------------------ | ------------------------------------------------------------------------------ | ------------------------ |
| `image`                  | png · jpg · gif · webp · svg · bmp · avif · ico                                | 주소                     |
| `video` · `audio`        | mp4 · webm · ogv · mov · m4v / mp3 · wav · ogg · oga · m4a · flac · aac · weba | 주소                     |
| `text`                   | 글 · 코드(CodeMirror, 강조 언어는 그 파일을 열 때 받는다) 79 가지 확장자       | 범위(처음 2 MB, 더 읽기) |
| `json-tree` · `csv`      | json · geojson · jsonl / csv · tsv                                             | 범위                     |
| `parquet`                | parquet(스키마 · 쪽 단위 행 · CVP 시계열 메타)                                 | 범위(필요한 행 묶음만)   |
| `pdf`                    | pdf(pdf.js, 워커)                                                              | 주소                     |
| `font`                   | ttf · otf · woff · woff2                                                       | 전체                     |
| `pointcloud` · `model3d` | ply · pcd / glb · gltf · obj · stl · fbx · dae · 3mf · ply · step · iges       | 전체                     |
| `svg-source`             | svg 의 원문                                                                    | 범위                     |
| `hex`                    | 확장자가 없거나 이진 확장자(bin · dat · exe · wasm …)인 파일                   | 범위                     |
| `archive`                | zip · cbz · tar · tgz(`onEnterArchive` 로 넘긴다)                              | 범위(목차만)             |

## 확장 뷰어

host 는 `extraViewers` 로 뷰어를 더한다. 매칭 · 메뉴 이름과 아이콘 · pane 지연 적재가 내장 뷰어와 같은 길을 탄다.
내장 id 와 같은 id 는 그 내장 뷰어를 바꾸고, 새 id 는 같은 점수의 내장 뷰어보다 앞에 온다.

```tsx
import {ClipboardList} from 'lucide-react';

import {SCORE_EXT, type ViewerExtension} from '@cvprun/viewers';

// 정의와 로더는 모듈 상수로 둔다. 셸은 로더 함수로 pane 모듈을 기억한다.
const loadManifest = () => import('./ManifestPane');

export const EXTRA_VIEWERS: readonly ViewerExtension[] = [
  {
    def: {
      id: 'my:manifest',
      input: 'bytes', // 'url' · 'range' · 'bytes'
      maxBytes: 32 * 1024 * 1024,
      labelKey: '',
      score: ctx => (ctx.name.endsWith('.manifest.json') ? SCORE_EXT + 1 : 0),
    },
    label: 'Manifest',
    icon: ClipboardList,
    load: loadManifest,
  },
];
```

pane 은 `ViewerPaneProps` 를 받는 컴포넌트의 기본 내보내기다.

| prop                | 뜻                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `source` · `ctx`    | 소스와 종류 판정. `input: 'range'` 는 `source.read` 로 직접 읽는다                        |
| `objectUrl`         | `input: 'url'` 일 때 셸이 준비한 주소                                                     |
| `data`              | `input: 'bytes'` 일 때 셸이 읽은 바이트(`maxBytes` 를 넘으면 셸이 내려받기 안내로 바꾼다) |
| `toolbarSlot`       | 셸 아래 띠에 도구를 그릴 자리. `PaneToolbarSlot` 으로 감싸면 portal 로 그린다             |
| `arrowInterceptRef` | 화살표 키를 pane 이 쓰면(확대한 그림 옮기기 등) `true` 를 돌려 셸의 형제 이동을 막는다    |

pane 이 쓸 수 있는 도우미: `PaneStatus`(읽는 중 · 오류) · `ReadMoreBar`(더 읽기) · `useSourceText`(범위로 글
읽기). 데모의 `demo/viewers/` 가 `.cvp.json` 요약 pane 을 더하는 예다.

## 문구

뷰어의 문구는 i18next 네임스페이스 `cvpViewers` 에 있고 한국어 · 영어를 낸다. host 의 i18next 에 등록한다. 빠뜨리면
뷰어가 문구 키를 그대로 보인다.

```ts
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';

import {viewersI18n} from '@cvprun/viewers';

void i18n.use(initReactI18next).init({
  lng: 'ko',
  resources: {
    ko: {[viewersI18n.ns]: viewersI18n.resources.ko},
    en: {[viewersI18n.ns]: viewersI18n.resources.en},
  },
});
```

알림(내려받기 실패 등)은 sonner 의 `toast` 로 낸다. host 가 `<Toaster />` 를 둔다.

## CSS

- Tailwind 없이: `import '@cvprun/viewers/style.css'`
- Tailwind v4 와 함께: 자기 CSS 에서 `@import 'tailwindcss';` 다음에 `@import '@cvprun/viewers/theme.css';` 를 두고
  `@source "../node_modules/@cvprun/viewers/dist-lib";` 를 더한다. 뷰어의 클래스가 host 의 것과 한 번에 만들어진다

다크 모드는 `<html class="dark">` 를 따르고, `light` · `dark` 가 없으면 OS 설정을 따른다.

## 워커 · wasm · CSP

pdf.js 워커와 occt-import-js(STEP · IGES)의 글루 · wasm 은 소비자의 번들러(Vite)가 자산으로 낸다. host 의 CSP 에
필요한 지시어와 조각 크기는 [게시](publishing.md) 에 있다.

## core 만 쓰기

화면이 없는 곳(Worker · CLI · 서버)에서는 `@cvprun/viewers/core` 만 가져온다.

```ts
import {
  createMemorySource,
  describeParquet,
  fileSourceBuffer,
  fileTypeContext,
  openArchive,
  resolveViewers,
} from '@cvprun/viewers/core';
import {parquetMetadataAsync} from 'hyparquet';

// 이 파일을 어느 뷰어로 열 수 있는가.
const ids = resolveViewers(fileTypeContext('scan.ply', '')).map(def => def.id); // ['pointcloud', 'model3d']

// zip 의 목차.
const zip = createMemorySource(bytes, {id: 'upload:1', name: 'photos.zip'});
const index = await openArchive(zip);

// Parquet 의 스키마(필요한 범위만 읽는다).
const metadata = await parquetMetadataAsync(fileSourceBuffer(parquetSource));
const info = describeParquet(metadata); // {rows, rowGroups, columns, codecs, cvp?}
```
