# 파일 소스

뷰어는 바이트가 어디서 오는지 모른다. 놓은 파일이든, 서버의 객체든, 아카이브 안의 항목이든 `FileSource` 하나로
읽는다. 셸(`ViewerShell`)과 pane 은 이 인터페이스만 부른다. 그래서 폴더와 아카이브가 뷰어에게 구분되지 않는다.
계약은 `src/lib/file-source/types.ts` 에 있고 `@cvprun/viewers/core` 가 낸다.

## 계약

| 항목                          | 뜻                                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                          | 캐시 키. 같은 바이트면 같은 값이고, 내용이 바뀌면 달라진다                                                                                       |
| `locator`(선택)               | 버전을 뺀 위치 키. 같은 파일의 새 버전은 같은 값이다(화면이 "같은 파일을 보고 있다" 를 안다)                                                     |
| `name` · `path` · `size`      | 표시용 이름 · 경로(폴더 경로 또는 `archive.zip!/inner/`) · 바이트 수                                                                             |
| `declaredMime`                | 저장소 · 아카이브에 기록된 타입. 비어 있거나 `application/octet-stream` 일 수 있다                                                               |
| `unsupportedReason`(선택)     | `encrypted` · `compression`. 목록에는 보이지만 열 수 없는 항목이다. 셸이 뷰어를 띄우지 않고 까닭을 알린다                                        |
| `read(range, signal)`         | 부분 읽기. 범위를 벗어나면 잘라서 돌려준다. 텍스트 · CSV · Parquet · Hex · 아카이브가 쓴다                                                       |
| `readAll(onProgress, signal)` | 전체 읽기. 3D · 글꼴처럼 통째로 있어야 하는 뷰어가 쓴다. 진행률(`DownloadProgress`)을 알린다                                                     |
| `url()`                       | `<img>` · `<video>` · pdf.js 에 물릴 주소(`SourceUrl`). `mode` 는 `direct`(바로 받는 주소) · `proxy`(같은 출처의 Range 주소) · `blob`(ObjectURL) |
| `previewUrl()`                | 바이트를 받지 않고 얻을 수 있는 표시용 주소. 없으면 null(스트립 썸네일이 쓴다)                                                                   |
| `prefetch()`                  | 곧 볼 파일을 데운다. 바이트를 억지로 받지는 않는다                                                                                               |
| `stats`(선택)                 | 지금까지 주고받은 양(`SourceStats`). 정보 패널이 보인다                                                                                          |
| `write` · `saveAs`(선택)      | 편집 확장을 위한 계약. 이 라이브러리의 뷰어는 부르지 않는다. 충돌은 `WriteConflictError` · `SaveAsConflictError` 로 알린다                       |
| `dispose()`                   | ObjectURL 해제 · 캐시 폐기. 소스를 더 쓰지 않을 때 반드시 부른다                                                                                 |

## 라이브러리가 내는 소스

| 함수                                                          | 쓰는 곳                                                                                                               |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `createBlobSource(blob, {id, name, path?, declaredMime?})`    | 놓은 파일 · 고른 파일(`File` 은 `Blob` 이다). `read` 는 `blob.slice`, `url` 은 ObjectURL 이다                         |
| `createMemorySource(bytes, {id, name, path?, declaredMime?})` | 메모리의 바이트(풀어 둔 gzip 등)                                                                                      |
| `createArchiveEntrySource({parent, index, entry, path?})`     | 아카이브 안의 항목. 저장(stored) 항목은 부모의 범위 읽기로, 압축(deflate) 항목은 풀어서 읽는다(`ENTRY_INFLATE_LIMIT`) |

## 아카이브

```ts
import {
  createArchiveEntrySource,
  createBlobSource,
  listDir,
  openArchive,
} from '@cvprun/viewers/core';

const zip = createBlobSource(file, {id: 'drop:1', name: file.name});
const index = await openArchive(zip); // zip · cbz · tar · tgz(.tar.gz)
const {folders, files} = listDir(index, 'photos/'); // 한 폴더의 하위 폴더와 파일
const entry = createArchiveEntrySource({parent: zip, index, entry: files[0]});
```

목차는 중앙 디렉터리(zip) · 머리(tar)만 범위 읽기로 받는다. 한 번 읽은 목차는 소스의 `id` 로 캐시한다
(`clearArchiveCache` 로 비운다). 읽지 못하는 아카이브는 `ArchiveFormatError`, 너무 큰 gzip 은 `ArchiveTooLargeError`
를 던진다. 파일 이름 인코딩(UTF-8 · EUC-KR · Windows-1252)은 zip 의 UTF-8 플래그와 내용으로 고르고 `openArchive(source, {encoding})` 로
강제할 수 있다.

## host 의 소스

서버의 파일을 보이려면 host 가 `FileSource` 를 직접 구현한다. 가장 작은 꼴은 `read` · `readAll` · `url` 셋이다.

```ts
import type {FileSource} from '@cvprun/viewers/core';

function createUrlSource(url: string, name: string, size: number): FileSource {
  return {
    id: url,
    name,
    path: '/',
    size,
    declaredMime: '',
    async read({offset, length}, signal) {
      const end = length === undefined ? size - 1 : Math.min(size, offset + length) - 1;
      const res = await fetch(url, {
        headers: {Range: `bytes=${offset}-${end}`},
        signal,
      });
      return new Uint8Array(await res.arrayBuffer());
    },
    async readAll(_onProgress, signal) {
      return (await fetch(url, {signal})).arrayBuffer();
    },
    url: async () => ({url, mode: 'direct'}),
    previewUrl: async () => null,
    prefetch: async () => {},
    dispose() {},
  };
}
```

범위 읽기를 묶어 캐시하려면 `ChunkedReader`(조각 크기 `DEFAULT_CHUNK_SIZE`, 캐시 상한 `DEFAULT_MAX_CACHE_BYTES`)를
쓴다. 앞 바이트로 종류를 짐작하려면 `sniffMime(head)` 에 앞 `SNIFF_HEAD_BYTES` 바이트를 준다.
