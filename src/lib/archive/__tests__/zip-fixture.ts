/**
 * 테스트용 ZIP 을 손으로 조립한다.
 *
 * 라이브러리로 만들면 그 라이브러리가 쓰지 않는 조합(ZIP64, EUC-KR 파일명,
 * 암호화 플래그, 미지원 압축 방식)을 시험할 수 없다. 파서가 실제로 만나는
 * 것들이라 직접 짓는다.
 */

export interface FixtureEntry {
  /** 아카이브 안 경로. 디렉토리는 `/` 로 끝낸다. */
  name: string;
  /** 무압축이면 이 바이트가 그대로 들어간다. */
  data?: Uint8Array;
  /** 0 = store, 8 = deflate, 그 외는 미지원 방식 흉내. */
  method?: number;
  /** 파일명 바이트를 직접 준다(EUC-KR 등). */
  rawName?: Uint8Array;
  /** bit 11(UTF-8) 플래그. */
  utf8?: boolean;
  /** bit 0(암호화) 플래그. */
  encrypted?: boolean;
  /** 중앙 디렉토리의 크기·오프셋을 0xFFFFFFFF 로 두고 ZIP64 extra 로 넘긴다. */
  zip64?: boolean;
}

const encoder = new TextEncoder();

function u16(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

function u32(value: number): number[] {
  return [
    value & 0xff,
    (value >> 8) & 0xff,
    (value >> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
}

function u64(value: number): number[] {
  const out: number[] = [];
  let remaining = BigInt(value);
  for (let i = 0; i < 8; i += 1) {
    out.push(Number(remaining & 0xffn));
    remaining >>= 8n;
  }
  return out;
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  void writer.write(bytes as Uint8Array<ArrayBuffer>);
  void writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

/** 큰 payload 를 스프레드로 밀어 넣으면 호출 스택이 넘친다 — 조각으로 모은다. */
function concat(parts: (Uint8Array | number[])[]): Uint8Array {
  const total = parts.reduce(
    (sum, part) => sum + (part instanceof Uint8Array ? part.byteLength : part.length),
    0
  );
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    const bytes = part instanceof Uint8Array ? part : Uint8Array.from(part);
    out.set(bytes, at);
    at += bytes.byteLength;
  }
  return out;
}

export async function buildZip(
  entries: FixtureEntry[],
  options: {comment?: string} = {}
): Promise<Uint8Array> {
  const local: (Uint8Array | number[])[] = [];
  const central: number[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = entry.rawName ?? encoder.encode(entry.name);
    const raw = entry.data ?? new Uint8Array(0);
    const method = entry.method ?? 0;
    const payload =
      method === 8 ? await deflateRaw(raw) : method === 0 ? raw : new Uint8Array(raw);

    let flags = 0;
    if (entry.utf8 ?? !entry.rawName) {
      flags |= 0x0800;
    }
    if (entry.encrypted) {
      flags |= 0x0001;
    }

    const localOffset = offset;
    const header = [
      ...u32(0x04034b50),
      ...u16(20),
      ...u16(flags),
      ...u16(method),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(payload.byteLength),
      ...u32(raw.byteLength),
      ...u16(nameBytes.byteLength),
      ...u16(0),
    ];
    local.push(header, nameBytes, payload);
    offset += header.length + nameBytes.byteLength + payload.byteLength;

    const zip64Extra = entry.zip64
      ? [
          ...u16(0x0001),
          ...u16(24),
          ...u64(raw.byteLength),
          ...u64(payload.byteLength),
          ...u64(localOffset),
        ]
      : [];

    central.push(
      ...u32(0x02014b50),
      ...u16(20),
      ...u16(20),
      ...u16(flags),
      ...u16(method),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(entry.zip64 ? 0xffffffff : payload.byteLength),
      ...u32(entry.zip64 ? 0xffffffff : raw.byteLength),
      ...u16(nameBytes.byteLength),
      ...u16(zip64Extra.length),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(entry.zip64 ? 0xffffffff : localOffset),
      ...nameBytes,
      ...zip64Extra
    );
  }

  const localBytes = concat(local);
  const cdOffset = localBytes.byteLength;
  const commentBytes = encoder.encode(options.comment ?? '');
  const eocd = [
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(entries.length),
    ...u16(entries.length),
    ...u32(central.length),
    ...u32(cdOffset),
    ...u16(commentBytes.byteLength),
  ];

  return concat([localBytes, central, eocd, commentBytes]);
}

/** EUC-KR 로 인코딩된 "한글.txt" 파일명 바이트. */
export const EUC_KR_NAME = {
  bytes: new Uint8Array([0xc7, 0xd1, 0xb1, 0xdb, 0x2e, 0x74, 0x78, 0x74]),
  text: '한글.txt',
};
