/**
 * TAR 인덱서.
 *
 * TAR 에는 목차가 없다 — 헤더와 데이터가 번갈아 놓인 줄이다. 그래서 헤더만
 * 훑고 데이터 구간은 **읽지 않고 건너뛴다**. 파일이 1만 개여도 헤더 5MiB 면
 * 목록이 서고, 그 뒤로는 엔트리마다 자기 구간만 읽는다.
 */

import type {FileSource} from '@/lib/file-source';

import {ArchiveFormatError} from '@/lib/archive/types';

import type {ArchiveEntry, ArchiveIndex} from '@/lib/archive/types';

const BLOCK = 512;
/** 헤더를 훑을 때 한 번에 받아 오는 양. */
const SCAN_CHUNK = 1024 * 1024;

/** 목록에는 보이지만 열 수는 없는 타입(링크·장치 파일 등). */
const OPENABLE_TYPES = new Set(['0', '\0', '7']);

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const code = bytes[offset + i];
    if (code === 0) {
      break;
    }
    out += String.fromCharCode(code);
  }
  return out.trim();
}

/**
 * 크기 필드를 읽는다.
 *
 * 보통은 8진수 ASCII 지만 8GiB 를 넘으면 표현할 수 없다. GNU 는 최상위 비트를
 * 세우고 나머지를 base-256 빅엔디언으로 적는다 — 그 분기가 없으면 큰 파일이
 * 통째로 0바이트로 보인다.
 */
export function readNumeric(bytes: Uint8Array, offset: number, length: number): number {
  if ((bytes[offset] & 0x80) !== 0) {
    let value = 0n;
    for (let i = 1; i < length; i += 1) {
      value = (value << 8n) | BigInt(bytes[offset + i]);
    }
    return Number(value);
  }
  const text = ascii(bytes, offset, length).replace(/[^0-7]/g, '');
  return text ? parseInt(text, 8) : 0;
}

/** 512 바이트 경계로 올린다. */
function roundUp(size: number): number {
  return Math.ceil(size / BLOCK) * BLOCK;
}

function isZeroBlock(block: Uint8Array): boolean {
  return block.every(byte => byte === 0);
}

/** pax 확장 헤더(`길이 키=값\n` 의 나열)를 읽는다. */
export function parsePax(bytes: Uint8Array): Record<string, string> {
  const text = new TextDecoder().decode(bytes);
  const out: Record<string, string> = {};
  let cursor = 0;
  while (cursor < text.length) {
    const space = text.indexOf(' ', cursor);
    if (space < 0) {
      break;
    }
    const length = Number(text.slice(cursor, space));
    if (!Number.isFinite(length) || length <= 0) {
      break;
    }
    const record = text.slice(space + 1, cursor + length).replace(/\n$/, '');
    const equals = record.indexOf('=');
    if (equals > 0) {
      out[record.slice(0, equals)] = record.slice(equals + 1);
    }
    cursor += length;
  }
  return out;
}

/**
 * 순차 읽기를 청크로 감싼다. 헤더는 512B 씩 흩어져 있는데 그때마다 요청하면
 * 파일 수만큼 왕복이 생긴다.
 */
class BlockReader {
  private buffer: Uint8Array = new Uint8Array(0);
  private bufferStart = 0;

  constructor(
    private readonly source: FileSource,
    private readonly signal?: AbortSignal
  ) {}

  async read(offset: number, length: number): Promise<Uint8Array | null> {
    if (offset + length > this.source.size) {
      return null;
    }
    const end = this.bufferStart + this.buffer.byteLength;
    if (offset < this.bufferStart || offset + length > end) {
      const want = Math.min(Math.max(length, SCAN_CHUNK), this.source.size - offset);
      this.buffer = await this.source.read({offset, length: want}, this.signal);
      this.bufferStart = offset;
    }
    const at = offset - this.bufferStart;
    return this.buffer.subarray(at, at + length);
  }
}

/** TAR 을 훑어 인덱스를 만든다. */
export async function openTar(
  source: FileSource,
  signal?: AbortSignal
): Promise<ArchiveIndex> {
  const reader = new BlockReader(source, signal);
  const entries: ArchiveEntry[] = [];
  const warnings: string[] = [];

  let offset = 0;
  let zeroBlocks = 0;
  /** GNU longname·pax 가 다음 엔트리에 넘겨 주는 값. */
  let pendingName: string | null = null;
  let pendingSize: number | null = null;
  let sawHeader = false;

  while (offset + BLOCK <= source.size) {
    const header = await reader.read(offset, BLOCK);
    if (!header) {
      break;
    }
    if (isZeroBlock(header)) {
      zeroBlocks += 1;
      offset += BLOCK;
      // 제로 블록 둘이면 아카이브 끝이다.
      if (zeroBlocks >= 2) {
        break;
      }
      continue;
    }
    zeroBlocks = 0;

    const magic = ascii(header, 257, 5);
    if (!sawHeader && magic !== 'ustar') {
      // 첫 헤더가 tar 처럼 생기지 않았으면 tar 가 아니다.
      const name = ascii(header, 0, 100);
      if (!name) {
        throw new ArchiveFormatError('Not a tar archive');
      }
    }
    sawHeader = true;

    const rawName = ascii(header, 0, 100);
    const prefix = magic === 'ustar' ? ascii(header, 345, 155) : '';
    const size = readNumeric(header, 124, 12);
    const mtimeSeconds = readNumeric(header, 136, 12);
    const typeflag = String.fromCharCode(header[156] || 0x30);

    const dataOffset = offset + BLOCK;
    const next = dataOffset + roundUp(size);

    // 확장 헤더는 엔트리가 아니라 다음 엔트리에 붙는 정보다.
    if (typeflag === 'L' || typeflag === 'K') {
      const body = await reader.read(dataOffset, size);
      if (typeflag === 'L' && body) {
        pendingName = new TextDecoder().decode(body).replace(/\0+$/, '');
      }
      offset = next;
      continue;
    }
    if (typeflag === 'x' || typeflag === 'X') {
      const body = await reader.read(dataOffset, size);
      if (body) {
        const pax = parsePax(body);
        if (pax.path) {
          pendingName = pax.path;
        }
        if (pax.size) {
          pendingSize = Number(pax.size);
        }
      }
      offset = next;
      continue;
    }
    if (typeflag === 'g') {
      // 전역 pax 는 이 뷰어가 쓰는 값이 없다.
      offset = next;
      continue;
    }

    const fullName = pendingName ?? (prefix ? `${prefix}/${rawName}` : rawName);
    const realSize = pendingSize ?? size;
    pendingName = null;
    pendingSize = null;

    const normalized = fullName.replace(/\\/g, '/').replace(/^\/+/, '');
    const dir = typeflag === '5' || normalized.endsWith('/');
    const path = dir ? normalized.replace(/\/+$/, '') : normalized;

    if (!path || path.split('/').includes('..')) {
      warnings.push(`unsafe-path:${fullName}`);
      offset = dataOffset + roundUp(realSize);
      continue;
    }

    entries.push({
      path,
      name: path.split('/').pop() ?? path,
      dir,
      size: dir ? 0 : realSize,
      compressedSize: dir ? 0 : realSize,
      // TAR 은 압축하지 않는다 — 열 수 없는 타입만 걸러 낸다.
      storage: dir || OPENABLE_TYPES.has(typeflag) ? 'stored' : 'unsupported',
      dataOffset,
      mtime: mtimeSeconds ? new Date(mtimeSeconds * 1000) : undefined,
    });

    offset = dataOffset + roundUp(realSize);
  }

  if (entries.length === 0 && !sawHeader) {
    throw new ArchiveFormatError('Not a tar archive');
  }

  return {format: 'tar', entries, encoding: 'utf-8', warnings};
}
