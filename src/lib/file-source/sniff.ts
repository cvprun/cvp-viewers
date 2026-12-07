/**
 * 선두 바이트로 파일 종류를 판별한다(매직 넘버 스니핑).
 *
 * 스토리지에 저장된 mime 이 비어 있거나 `application/octet-stream` 인 경우가 흔해
 * (업로더가 타입을 못 정한 파일, 에이전트 산출물) 확장자마저 없거나 낯설면
 * 뷰어를 고를 근거가 없다. Range 로 선두 4KiB 만 읽으면 되므로 값이 싸다.
 *
 * 여기서 돌려주는 것은 **힌트**다 — 확장자·저장 타입이 더 구체적이면 그쪽을
 * 우선한다(뷰어 레지스트리의 점수 규칙).
 */

/** 스니핑에 필요한 선두 바이트 수. TAR 는 `ustar`@257 이라 512 를 넘겨야 한다. */
export const SNIFF_HEAD_BYTES = 4096;

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.byteLength < offset + signature.length) {
    return false;
  }
  return signature.every((b, i) => bytes[offset + i] === b);
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.byteLength < offset + length) {
    return '';
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

interface Signature {
  mime: string;
  test: (bytes: Uint8Array) => boolean;
}

const SIGNATURES: Signature[] = [
  {mime: 'image/png', test: b => startsWith(b, [0x89, 0x50, 0x4e, 0x47])},
  {mime: 'image/jpeg', test: b => startsWith(b, [0xff, 0xd8, 0xff])},
  {mime: 'image/gif', test: b => ascii(b, 0, 4) === 'GIF8'},
  {
    mime: 'image/webp',
    test: b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP',
  },
  {mime: 'image/bmp', test: b => ascii(b, 0, 2) === 'BM'},
  {mime: 'application/pdf', test: b => ascii(b, 0, 5) === '%PDF-'},
  // Parquet 은 파일 앞뒤가 모두 `PAR1` 이다. 선두만 보면 된다.
  {mime: 'application/vnd.apache.parquet', test: b => ascii(b, 0, 4) === 'PAR1'},
  {mime: 'application/gzip', test: b => startsWith(b, [0x1f, 0x8b])},
  {
    mime: 'application/zip',
    test: b =>
      startsWith(b, [0x50, 0x4b, 0x03, 0x04]) ||
      startsWith(b, [0x50, 0x4b, 0x05, 0x06]) ||
      startsWith(b, [0x50, 0x4b, 0x07, 0x08]),
  },
  {
    mime: 'application/x-7z-compressed',
    test: b => startsWith(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]),
  },
  {mime: 'application/vnd.rar', test: b => ascii(b, 0, 4) === 'Rar!'},
  {
    mime: 'application/x-cfb',
    test: b => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  {mime: 'application/x-tar', test: b => ascii(b, 257, 5) === 'ustar'},
  {mime: 'font/woff', test: b => ascii(b, 0, 4) === 'wOFF'},
  {mime: 'font/woff2', test: b => ascii(b, 0, 4) === 'wOF2'},
  {mime: 'font/otf', test: b => ascii(b, 0, 4) === 'OTTO'},
  {mime: 'font/ttf', test: b => startsWith(b, [0x00, 0x01, 0x00, 0x00])},
  {mime: 'font/ttf', test: b => ascii(b, 0, 4) === 'true'},
  {mime: 'audio/ogg', test: b => ascii(b, 0, 4) === 'OggS'},
  {mime: 'audio/flac', test: b => ascii(b, 0, 4) === 'fLaC'},
  {mime: 'audio/mpeg', test: b => ascii(b, 0, 3) === 'ID3'},
  {
    mime: 'video/mp4',
    test: b => ascii(b, 4, 4) === 'ftyp' && !['avif', 'avis'].includes(ascii(b, 8, 4)),
  },
  {
    mime: 'image/avif',
    test: b => ascii(b, 4, 4) === 'ftyp' && ascii(b, 8, 4) === 'avif',
  },
  {
    mime: 'video/webm',
    test: b => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]),
  },
];

/** 앞부분 텍스트에서 찾는 마커. XML 선언 뒤에 오는 루트 태그도 잡는다. */
const TEXT_MARKERS: {mime: string; pattern: RegExp}[] = [
  {mime: 'application/vnd.jgraph.mxfile', pattern: /<mxfile[\s>]/},
  {mime: 'image/svg+xml', pattern: /<svg[\s>]/},
];

function decodeTextHead(bytes: Uint8Array): string | null {
  // NUL 이 있으면 바이너리로 본다 — 텍스트 판정을 여기서 끊어야 hex 로 떨어진다.
  if (bytes.includes(0)) {
    return null;
  }
  try {
    // 마지막 문자가 멀티바이트 중간에서 잘렸을 수 있으므로 fatal 을 쓰지 않는다.
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return null;
  }
}

/**
 * 선두 바이트로 mime 을 추측한다. 근거가 없으면 null.
 *
 * @param head 파일 선두 바이트(최소 512, 권장 `SNIFF_HEAD_BYTES`).
 */
export function sniffMime(head: Uint8Array): string | null {
  if (head.byteLength === 0) {
    return null;
  }
  for (const sig of SIGNATURES) {
    if (sig.test(head)) {
      return sig.mime;
    }
  }

  const text = decodeTextHead(head);
  if (text === null) {
    return null;
  }
  const sample = text.slice(0, 1024);
  for (const marker of TEXT_MARKERS) {
    if (marker.pattern.test(sample)) {
      return marker.mime;
    }
  }
  const trimmed = sample.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'application/json';
  }
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<')) {
    return 'application/xml';
  }
  return 'text/plain';
}
