/**
 * 시험용 무압축 ZIP. 데모 시험은 라이브러리의 `src/` 를 가져오지 않으므로(docs/guides/demo-app.md "경계") 따로
 * 둔다. CRC 까지 적어 다른 도구로도 풀린다.
 */

const encoder = new TextEncoder();

const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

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

/** 경로 → 내용. 폴더 항목은 쓰지 않는다(경로에서 폴더가 생긴다). */
export function makeZip(
  files: Record<string, string | Uint8Array>
): Uint8Array<ArrayBuffer> {
  const local: number[] = [];
  const central: number[] = [];
  let count = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const crc = crc32(data);
    const offset = local.length;
    // 버전 · UTF-8 플래그 · 무압축 · 시각(0) · CRC · 크기 둘 · 이름 길이 · extra 길이.
    const common = [
      ...u16(0x0800),
      ...u16(0),
      ...u16(0),
      ...u16(0x21),
      ...u32(crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ];
    local.push(...u32(0x04034b50), ...u16(20), ...common, ...name, ...data);
    central.push(
      ...u32(0x02014b50),
      ...u16(20),
      ...u16(20),
      ...common,
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(offset),
      ...name
    );
    count++;
  }
  const end = [
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(count),
    ...u16(count),
    ...u32(central.length),
    ...u32(local.length),
    ...u16(0),
  ];
  return Uint8Array.from([...local, ...central, ...end]);
}
