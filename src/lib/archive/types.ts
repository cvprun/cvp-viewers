/**
 * 아카이브를 "폴더처럼" 다루기 위한 공통 타입.
 *
 * 목표는 뷰어와 파일 목록이 아카이브인지 폴더인지 몰라도 되게 하는 것이다.
 * 그래서 인덱스는 엔트리의 **바이트 위치**까지 들고 있고, 엔트리 하나하나는
 * `FileSource` 로 감싸져 폴더 안 파일과 같은 계약으로 읽힌다.
 */

export type ArchiveFormat = 'zip' | 'tar';

/** 엔트리 데이터를 꺼내는 방법. */
export type EntryStorage =
  | 'stored'
  /** deflate(raw). `DecompressionStream` 으로 푼다. */
  | 'deflate'
  /** 브라우저가 풀 수 없는 방식(암호화·LZMA·bzip2 등). */
  | 'unsupported';

export interface ArchiveEntry {
  /** 아카이브 루트 기준 경로. 항상 `/` 구분, 선두 `/` 없음. */
  path: string;
  /** 경로의 마지막 마디. */
  name: string;
  dir: boolean;
  /** 압축을 푼 크기. */
  size: number;
  compressedSize: number;
  storage: EntryStorage;
  /**
   * 데이터가 시작되는 아카이브 내 절대 오프셋.
   *
   * ZIP 은 로컬 헤더를 읽어야 확정되므로 인덱싱 시점에는 null 이다 — 엔트리를
   * 열 때 계산한다(중앙 디렉토리의 값과 다를 수 있다).
   */
  dataOffset: number | null;
  /** ZIP 의 로컬 헤더 위치. 데이터 오프셋을 늦게 구할 때 쓴다. */
  localHeaderOffset?: number;
  mtime?: Date;
  encrypted?: boolean;
}

/** 파일명 디코딩에 쓸 인코딩. */
export type ArchiveEncoding = 'utf-8' | 'euc-kr' | 'windows-1252';

export interface ArchiveIndex {
  format: ArchiveFormat;
  entries: ArchiveEntry[];
  /** 실제로 파일명을 디코딩한 인코딩. */
  encoding: ArchiveEncoding;
  /** 건너뛴 엔트리·의심스러운 경로 등 사용자에게 알릴 사항. */
  warnings: string[];
}

/** 아카이브가 너무 커서 메모리에 풀 수 없을 때. */
export class ArchiveTooLargeError extends Error {
  constructor(
    readonly size: number,
    readonly limit: number
  ) {
    super(`Archive is too large to expand in memory: ${size} > ${limit}`);
    this.name = 'ArchiveTooLargeError';
  }
}

/** 아카이브를 읽을 수 없을 때(형식 오류·잘린 파일). */
export class ArchiveFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveFormatError';
  }
}
