/**
 * 테스트용 TAR 을 손으로 조립한다.
 *
 * GNU longname·pax·base-256 크기처럼 흔한 도구가 잘 만들지 않는 조합까지
 * 시험해야 하므로 헤더를 직접 쓴다.
 */

export interface TarFixtureEntry {
  name: string;
  data?: Uint8Array;
  /** `0` 파일, `5` 디렉토리, `L` GNU longname, `x` pax, `2` 심볼릭 링크 … */
  typeflag?: string;
  /** ustar 의 prefix 필드(긴 경로를 둘로 나눌 때). */
  prefix?: string;
  /** 크기를 base-256 으로 적는다(8GiB 초과 표현). */
  base256?: boolean;
  /** ustar 매직을 빼고 옛 형식으로 적는다. */
  legacy?: boolean;
  mtime?: number;
}

const BLOCK = 512;
const encoder = new TextEncoder();

function writeAscii(block: Uint8Array, offset: number, value: string, length: number) {
  const bytes = encoder.encode(value).subarray(0, length);
  block.set(bytes, offset);
}

function writeOctal(block: Uint8Array, offset: number, value: number, length: number) {
  writeAscii(block, offset, value.toString(8).padStart(length - 1, '0'), length);
}

function writeBase256(
  block: Uint8Array,
  offset: number,
  value: number,
  length: number
) {
  let remaining = BigInt(value);
  for (let i = length - 1; i >= 1; i -= 1) {
    block[offset + i] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  block[offset] = 0x80;
}

function header(entry: TarFixtureEntry, size: number): Uint8Array {
  const block = new Uint8Array(BLOCK);
  writeAscii(block, 0, entry.name, 100);
  writeOctal(block, 100, 0o644, 8);
  writeOctal(block, 108, 0, 8);
  writeOctal(block, 116, 0, 8);
  if (entry.base256) {
    writeBase256(block, 124, size, 12);
  } else {
    writeOctal(block, 124, size, 12);
  }
  writeOctal(block, 136, entry.mtime ?? 1_700_000_000, 12);
  // 체크섬 자리는 공백으로 두고(파서가 검사하지 않는다) 타입 플래그를 적는다.
  writeAscii(block, 148, '        ', 8);
  block[156] = (entry.typeflag ?? '0').charCodeAt(0);
  if (!entry.legacy) {
    writeAscii(block, 257, 'ustar', 6);
    writeAscii(block, 263, '00', 2);
    if (entry.prefix) {
      writeAscii(block, 345, entry.prefix, 155);
    }
  }
  return block;
}

function pad(bytes: Uint8Array): Uint8Array {
  const padded = new Uint8Array(Math.ceil(bytes.byteLength / BLOCK) * BLOCK);
  padded.set(bytes);
  return padded;
}

export function buildTar(entries: TarFixtureEntry[]): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const entry of entries) {
    const data = entry.data ?? new Uint8Array(0);
    parts.push(header(entry, data.byteLength));
    if (data.byteLength > 0) {
      parts.push(pad(data));
    }
  }
  // 끝을 알리는 제로 블록 두 개.
  parts.push(new Uint8Array(BLOCK * 2));

  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** pax 확장 헤더 본문(`길이 키=값\n`)을 만든다. */
export function paxRecord(key: string, value: string): Uint8Array {
  const body = ` ${key}=${value}\n`;
  let length = body.length + 1;
  // 길이 숫자 자체가 길이에 포함되므로 자릿수가 늘면 다시 센다.
  while (String(length).length + body.length !== length) {
    length = String(length).length + body.length;
  }
  return encoder.encode(`${length}${body}`);
}
