/**
 * 뷰어가 읽는 "바이트 소스" 계약.
 *
 * 파일 브라우저의 뷰어는 바이트가 어디서 오는지 몰라야 한다 — 스토리지의
 * 오브젝트든, 아카이브 안의 엔트리든, 메모리에 풀어 둔 버퍼든 같은 인터페이스로
 * 읽는다. 이 분리가 있어야 폴더와 아카이브가 뷰어 입장에서 구분되지 않는다.
 */

/** 전체 읽기의 진행률. `total` 을 모르면 null 이다. */
export interface DownloadProgress {
  loaded: number;
  total: number | null;
}

export interface ByteRange {
  offset: number;
  /** 생략하면 소스 끝까지. */
  length?: number;
}

/** `url()` 이 돌려주는 주소와 그 성격. */
export interface SourceUrl {
  url: string;
  /**
   * - `direct`: 스토리지 직행(presigned) URL. `<img>`·`<video>` 에 그대로 물린다.
   * - `proxy`: 같은 출처 Worker 의 `content` 주소. 쿠키 세션이 실리고 Range 를 받으므로 그대로 물린다
   *   (큰 동영상도 스트리밍된다).
   * - `blob`: 바이트를 받아 만든 ObjectURL. `dispose()` 가 해제한다.
   */
  mode: 'direct' | 'proxy' | 'blob';
  /**
   * 이 URL 에 직접 요청할 때 실어야 하는 헤더(프록시 경로의 Authorization 등).
   * `<img>` 처럼 헤더를 못 싣는 소비자는 `mode` 로 갈라 판단한다.
   */
  headers?: Record<string, string>;
}

/** 저장이 끝난 뒤의 상태. 다음 조건부 저장의 기준이 된다. */
export interface WriteResult {
  /** 새 ETag. provider 가 주지 않으면 null. */
  etag: string | null;
  size: number;
}

export interface WriteOptions {
  /** true 면 조건부 검사 없이 덮어쓴다(충돌을 사용자가 받아들인 경우). */
  force?: boolean;
  contentType?: string;
  signal?: AbortSignal;
}

/**
 * 내가 연 뒤에 남이 먼저 바꿨다.
 *
 * 이 실패는 사용자에게 물어야 하는 것이지 재시도할 것이 아니다 — 자동으로 다시
 * 쓰면 남의 저장을 조용히 지운다.
 */
export class WriteConflictError extends Error {
  constructor(readonly currentEtag: string | null) {
    super('The file changed after it was opened');
    this.name = 'WriteConflictError';
  }
}

/** "다른 이름으로 저장" 이 이미 있는 이름을 만났다. */
export class SaveAsConflictError extends Error {
  constructor(readonly name_: string) {
    super('A file with that name already exists');
    this.name = 'SaveAsConflictError';
  }
}

/** 소스가 실제로 주고받은 양. 개발 빌드의 진단용. */
export interface SourceStats {
  /** 네트워크 요청 수. */
  requests: number;
  /** 실제로 받아 온 바이트. */
  fetchedBytes: number;
  /** 캐시에서 바로 답한 청크 수. */
  hits: number;
  misses: number;
}

export interface FileSource {
  /** 캐시 키. 같은 바이트를 가리키면 같은 값이어야 한다. */
  readonly id: string;
  /**
   * 버전을 뺀 위치 키. 같은 파일의 새 버전은 같은 값이다.
   *
   * `id` 는 내용이 바뀌면 달라져야 하고(캐시), 화면은 "같은 파일을 계속 보고
   * 있다" 를 알아야 한다(저장 직후 뷰어가 초기화되지 않게). 두 요구가 갈리는
   * 자리라 값을 둘로 나눈다.
   */
  readonly locator?: string;
  readonly name: string;
  /** 표시용 경로(폴더 경로 또는 `archive.zip!/inner/`). */
  readonly path: string;
  readonly size: number;
  /** 스토리지·아카이브에 기록된 타입. 비어 있거나 generic 일 수 있다. */
  readonly declaredMime: string;

  /**
   * 이 소스를 읽을 수 없는 이유(있다면). 암호화된 ZIP 엔트리처럼 목록에는
   * 보이지만 열 수는 없는 항목을 위해 둔다 — 뷰어를 띄웠다가 실패시키는 대신
   * 셸이 미리 사정을 설명한다.
   */
  readonly unsupportedReason?: 'encrypted' | 'compression';

  /** 부분 읽기. 소스 범위를 벗어나면 잘라서 돌려준다. */
  read(range: ByteRange, signal?: AbortSignal): Promise<Uint8Array>;

  /** 전체 읽기. 진행률이 필요한 대형 뷰어(3D 등)가 쓴다. */
  readAll(
    onProgress?: (progress: DownloadProgress) => void,
    signal?: AbortSignal
  ): Promise<ArrayBuffer>;

  /** `<img>`·pdf.js 등에 물릴 주소. */
  url(): Promise<SourceUrl>;

  /**
   * 바이트를 받지 않고 얻을 수 있는 표시용 주소. 없으면 null.
   *
   * 스트립 썸네일처럼 "싸면 보여 주고 아니면 아이콘" 인 자리를 위한 것이다.
   * `url()` 은 프록시 경로에서 파일 전체를 받아 Blob 을 만들기 때문에
   * 목록에 늘어놓고 부를 수 없다.
   */
  previewUrl(): Promise<string | null>;

  /**
   * 곧 볼 파일을 미리 데워 둔다. 주소만 발급하고, 직행 주소면 브라우저 캐시에
   * 넣어 둔다 — 바이트를 강제로 받아 오지는 않는다.
   */
  prefetch(): Promise<void>;

  /**
   * 이 소스가 지금까지 실제로 주고받은 양. 없으면 세지 않는 소스다.
   *
   * "필요한 만큼만 받는다" 는 이 기능의 전제라 눈으로 확인할 수단이 필요하다 —
   * 개발 빌드의 정보 패널이 이 값을 보여 준다.
   */
  readonly stats?: SourceStats;

  /**
   * 제자리 덮어쓰기. **이 메서드가 없으면 편집할 수 없는 소스다** — 아카이브
   * 엔트리처럼 되쓸 곳이 없는 소스는 구현하지 않는다. 능력의 유무가 그대로
   * 화면의 편집 가능 여부가 된다.
   *
   * 연 뒤에 남이 바꿨으면 `WriteConflictError` 를 던진다(`force` 로 덮어쓴다).
   */
  write?(bytes: Uint8Array, options?: WriteOptions): Promise<WriteResult>;

  /**
   * 같은 폴더에 다른 이름으로 저장한다. 이름이 이미 있으면
   * `SaveAsConflictError`.
   */
  saveAs?(name: string, bytes: Uint8Array, contentType?: string): Promise<WriteResult>;

  /** ObjectURL 해제·캐시 폐기. 소스를 더 이상 쓰지 않을 때 반드시 호출한다. */
  dispose(): void;
}
