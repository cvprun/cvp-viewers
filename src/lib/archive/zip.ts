/**
 * ZIP(그리고 CBZ) 중앙 디렉토리 파서.
 *
 * 라이브러리를 들이지 않은 이유: 필요한 것은 (1) 끝에서 목차를 읽고 (2) 엔트리
 * 하나의 바이트 위치를 아는 것뿐이고, 압축 해제는 브라우저의
 * `DecompressionStream('deflate-raw')` 가 이미 해 준다. 목차만 읽으면 되므로
 * 300MB 아카이브도 첫 화면까지 수십 KB 면 된다.
 */

import type {FileSource} from '@/lib/file-source';

import {ArchiveFormatError} from '@/lib/archive/types';

import type {ArchiveEncoding, ArchiveEntry, ArchiveIndex} from '@/lib/archive/types';

const SIG_EOCD = 0x06054b50;
const SIG_EOCD64 = 0x06064b50;
const SIG_EOCD64_LOCATOR = 0x07064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

/** EOCD 는 최대 64KiB 코멘트를 달 수 있어 꼬리를 그만큼 훑는다. */
const EOCD_SEARCH_BYTES = 65536 + 22;
const EOCD_MIN_SIZE = 22;

const U16_MAX = 0xffff;
const U32_MAX = 0xffffffff;

/** 브라우저가 풀 수 있는 압축 방식. */
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

export interface OpenZipOptions {
  /** 파일명 인코딩을 강제한다. 생략하면 스스로 고른다. */
  encoding?: ArchiveEncoding;
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * 파일명을 디코딩한다.
 *
 * ZIP 은 UTF-8 플래그(bit 11)가 있을 때만 인코딩이 확실하다. 한국어 환경에서
 * 만든 압축 파일은 EUC-KR 파일명이 흔해서, 플래그가 없으면 UTF-8 을 엄격 모드로
 * 시도해 보고 실패하면 EUC-KR → CP1252 순으로 내려간다.
 */
export function decodeEntryName(
  raw: Uint8Array,
  utf8Flag: boolean,
  forced?: ArchiveEncoding
): {name: string; encoding: ArchiveEncoding} {
  const order: ArchiveEncoding[] = forced
    ? [forced]
    : utf8Flag
      ? ['utf-8']
      : ['utf-8', 'euc-kr', 'windows-1252'];

  for (const encoding of order) {
    try {
      const decoder = new TextDecoder(encoding, {fatal: encoding === 'utf-8'});
      return {name: decoder.decode(raw), encoding};
    } catch {
      // 다음 후보로.
    }
  }
  return {name: new TextDecoder('windows-1252').decode(raw), encoding: 'windows-1252'};
}

/**
 * 경로를 정규화한다. 아카이브 밖을 가리키는 엔트리는 받아들이지 않는다.
 * (풀어 쓰지 않고 보기만 해도, `..` 이 섞인 경로는 트리를 엉뚱하게 만든다.)
 */
export function normalizeEntryPath(raw: string): string | null {
  const path = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!path) {
    return null;
  }
  const segments = path.split('/');
  if (segments.some(segment => segment === '..')) {
    return null;
  }
  return path;
}

/** DOS 날짜·시각을 Date 로. 0 이면 undefined. */
function dosDate(time: number, date: number): Date | undefined {
  if (!time && !date) {
    return undefined;
  }
  return new Date(
    1980 + ((date >> 9) & 0x7f),
    ((date >> 5) & 0x0f) - 1,
    date & 0x1f,
    (time >> 11) & 0x1f,
    (time >> 5) & 0x3f,
    (time & 0x1f) * 2
  );
}

interface Eocd {
  entryCount: number;
  cdOffset: number;
  cdSize: number;
}

/** 꼬리에서 EOCD(그리고 필요하면 ZIP64 확장)를 찾는다. */
async function readEocd(source: FileSource, signal?: AbortSignal): Promise<Eocd> {
  const tailLength = Math.min(source.size, EOCD_SEARCH_BYTES);
  const tailOffset = source.size - tailLength;
  const tail = await source.read({offset: tailOffset, length: tailLength}, signal);
  const tailView = view(tail);

  let eocdAt = -1;
  for (let i = tail.byteLength - EOCD_MIN_SIZE; i >= 0; i -= 1) {
    if (tailView.getUint32(i, true) === SIG_EOCD) {
      eocdAt = i;
      break;
    }
  }
  if (eocdAt < 0) {
    throw new ArchiveFormatError('End of central directory not found');
  }

  let entryCount = tailView.getUint16(eocdAt + 10, true);
  let cdSize = tailView.getUint32(eocdAt + 12, true);
  let cdOffset = tailView.getUint32(eocdAt + 16, true);

  const needsZip64 =
    entryCount === U16_MAX || cdSize === U32_MAX || cdOffset === U32_MAX;
  if (!needsZip64) {
    return {entryCount, cdOffset, cdSize};
  }

  // ZIP64: EOCD 바로 앞 20바이트가 locator 이고, 거기 EOCD64 의 위치가 있다.
  const locatorAt = eocdAt - 20;
  if (locatorAt < 0 || tailView.getUint32(locatorAt, true) !== SIG_EOCD64_LOCATOR) {
    throw new ArchiveFormatError('ZIP64 locator not found');
  }
  const eocd64Offset = Number(tailView.getBigUint64(locatorAt + 8, true));
  const eocd64 = await source.read({offset: eocd64Offset, length: 56}, signal);
  const eocd64View = view(eocd64);
  if (eocd64View.getUint32(0, true) !== SIG_EOCD64) {
    throw new ArchiveFormatError('ZIP64 end of central directory not found');
  }
  entryCount = Number(eocd64View.getBigUint64(32, true));
  cdSize = Number(eocd64View.getBigUint64(40, true));
  cdOffset = Number(eocd64View.getBigUint64(48, true));
  return {entryCount, cdOffset, cdSize};
}

/** extra 필드에서 ZIP64 값을 꺼낸다. 순서는 uncomp → comp → localOffset. */
function readZip64Extra(
  extra: Uint8Array,
  need: {size: boolean; compressed: boolean; offset: boolean}
): {size?: number; compressed?: number; offset?: number} {
  const extraView = view(extra);
  let cursor = 0;
  while (cursor + 4 <= extra.byteLength) {
    const id = extraView.getUint16(cursor, true);
    const length = extraView.getUint16(cursor + 2, true);
    const body = cursor + 4;
    if (id !== 0x0001) {
      cursor = body + length;
      continue;
    }
    const out: {size?: number; compressed?: number; offset?: number} = {};
    let at = body;
    if (need.size && at + 8 <= body + length) {
      out.size = Number(extraView.getBigUint64(at, true));
      at += 8;
    }
    if (need.compressed && at + 8 <= body + length) {
      out.compressed = Number(extraView.getBigUint64(at, true));
      at += 8;
    }
    if (need.offset && at + 8 <= body + length) {
      out.offset = Number(extraView.getBigUint64(at, true));
    }
    return out;
  }
  return {};
}

function storageFor(method: number, encrypted: boolean) {
  if (encrypted) {
    return 'unsupported' as const;
  }
  if (method === METHOD_STORE) {
    return 'stored' as const;
  }
  if (method === METHOD_DEFLATE) {
    return 'deflate' as const;
  }
  return 'unsupported' as const;
}

/** ZIP 의 중앙 디렉토리를 읽어 인덱스를 만든다. */
export async function openZip(
  source: FileSource,
  options: OpenZipOptions = {},
  signal?: AbortSignal
): Promise<ArchiveIndex> {
  const {entryCount, cdOffset, cdSize} = await readEocd(source, signal);
  const cd = await source.read({offset: cdOffset, length: cdSize}, signal);
  const cdView = view(cd);

  const entries: ArchiveEntry[] = [];
  const warnings: string[] = [];
  let encoding: ArchiveEncoding = 'utf-8';
  let cursor = 0;

  for (let i = 0; i < entryCount && cursor + 46 <= cd.byteLength; i += 1) {
    if (cdView.getUint32(cursor, true) !== SIG_CENTRAL) {
      warnings.push('central-directory-truncated');
      break;
    }
    const flags = cdView.getUint16(cursor + 8, true);
    const method = cdView.getUint16(cursor + 10, true);
    const time = cdView.getUint16(cursor + 12, true);
    const date = cdView.getUint16(cursor + 14, true);
    let compressedSize = cdView.getUint32(cursor + 20, true);
    let size = cdView.getUint32(cursor + 24, true);
    const nameLength = cdView.getUint16(cursor + 28, true);
    const extraLength = cdView.getUint16(cursor + 30, true);
    const commentLength = cdView.getUint16(cursor + 32, true);
    let localHeaderOffset = cdView.getUint32(cursor + 42, true);

    const nameAt = cursor + 46;
    const extraAt = nameAt + nameLength;
    const rawName = cd.subarray(nameAt, extraAt);
    const extra = cd.subarray(extraAt, extraAt + extraLength);

    const zip64 = readZip64Extra(extra, {
      size: size === U32_MAX,
      compressed: compressedSize === U32_MAX,
      offset: localHeaderOffset === U32_MAX,
    });
    size = zip64.size ?? size;
    compressedSize = zip64.compressed ?? compressedSize;
    localHeaderOffset = zip64.offset ?? localHeaderOffset;

    const decoded = decodeEntryName(rawName, (flags & 0x0800) !== 0, options.encoding);
    if (decoded.encoding !== 'utf-8') {
      encoding = decoded.encoding;
    }
    const path = normalizeEntryPath(decoded.name);
    cursor = extraAt + extraLength + commentLength;

    if (path === null) {
      warnings.push(`unsafe-path:${decoded.name}`);
      continue;
    }

    const encrypted = (flags & 0x0001) !== 0;
    const dir = path.endsWith('/');
    entries.push({
      path: dir ? path.slice(0, -1) : path,
      name: (dir ? path.slice(0, -1) : path).split('/').pop() ?? path,
      dir,
      size,
      compressedSize,
      storage: dir ? 'stored' : storageFor(method, encrypted),
      dataOffset: null,
      localHeaderOffset,
      mtime: dosDate(time, date),
      encrypted,
    });
  }

  return {format: 'zip', entries, encoding, warnings};
}

/**
 * 엔트리의 데이터 시작 위치를 확정한다.
 *
 * 중앙 디렉토리의 이름·extra 길이가 로컬 헤더의 것과 다를 수 있어(쓰는 쪽이
 * 자유롭다) 로컬 헤더를 직접 읽어야 한다. 엔트리를 열 때 한 번만 한다.
 */
export async function resolveDataOffset(
  source: FileSource,
  entry: ArchiveEntry,
  signal?: AbortSignal
): Promise<number> {
  if (entry.dataOffset !== null) {
    return entry.dataOffset;
  }
  if (entry.localHeaderOffset === undefined) {
    throw new ArchiveFormatError('Entry has no local header offset');
  }
  const header = await source.read(
    {offset: entry.localHeaderOffset, length: 30},
    signal
  );
  const headerView = view(header);
  if (headerView.getUint32(0, true) !== SIG_LOCAL) {
    throw new ArchiveFormatError('Local file header not found');
  }
  const nameLength = headerView.getUint16(26, true);
  const extraLength = headerView.getUint16(28, true);
  const offset = entry.localHeaderOffset + 30 + nameLength + extraLength;
  entry.dataOffset = offset;
  return offset;
}
