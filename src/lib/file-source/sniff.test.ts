import {describe, expect, it} from 'vitest';

import {sniffMime} from '@/lib/file-source/sniff';

function bytes(...values: (number | string)[]): Uint8Array {
  const out: number[] = [];
  for (const value of values) {
    if (typeof value === 'number') {
      out.push(value);
    } else {
      for (const ch of value) {
        out.push(ch.charCodeAt(0));
      }
    }
  }
  return new Uint8Array(out);
}

/** 지정 오프셋에 시그니처를 심은 크기 `size` 버퍼. */
function at(offset: number, signature: Uint8Array, size = 1024): Uint8Array {
  const buf = new Uint8Array(size);
  buf.set(signature, offset);
  return buf;
}

describe('sniffMime', () => {
  it.each([
    ['image/png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
    ['image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0)],
    ['image/gif', bytes('GIF89a')],
    ['image/bmp', bytes('BM', 0x00, 0x00)],
    ['application/pdf', bytes('%PDF-1.7')],
    ['application/vnd.apache.parquet', bytes('PAR1', 0x15, 0x04)],
    ['application/gzip', bytes(0x1f, 0x8b, 0x08, 0x00)],
    ['application/zip', bytes(0x50, 0x4b, 0x03, 0x04)],
    ['application/zip', bytes(0x50, 0x4b, 0x05, 0x06)],
    ['application/x-7z-compressed', bytes(0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)],
    ['application/vnd.rar', bytes('Rar!', 0x1a, 0x07)],
    ['application/x-cfb', bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)],
    ['font/woff', bytes('wOFF')],
    ['font/woff2', bytes('wOF2')],
    ['font/otf', bytes('OTTO')],
    ['font/ttf', bytes(0x00, 0x01, 0x00, 0x00)],
    ['audio/ogg', bytes('OggS')],
    ['audio/flac', bytes('fLaC')],
    ['audio/mpeg', bytes('ID3', 0x03)],
    ['video/webm', bytes(0x1a, 0x45, 0xdf, 0xa3)],
  ])('detects %s', (mime, head) => {
    expect(sniffMime(head)).toBe(mime);
  });

  it('detects webp only when the RIFF form type matches', () => {
    expect(sniffMime(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('image/webp');
    expect(sniffMime(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).not.toBe('image/webp');
  });

  it('separates mp4 from avif by the ftyp brand', () => {
    expect(sniffMime(bytes(0, 0, 0, 0x18, 'ftyp', 'isom'))).toBe('video/mp4');
    expect(sniffMime(bytes(0, 0, 0, 0x18, 'ftyp', 'avif'))).toBe('image/avif');
  });

  it('detects tar by the ustar magic at offset 257', () => {
    expect(sniffMime(at(257, bytes('ustar')))).toBe('application/x-tar');
  });

  it('detects drawio and svg markers inside text', () => {
    expect(sniffMime(bytes('<mxfile host="app.diagrams.net">'))).toBe(
      'application/vnd.jgraph.mxfile'
    );
    expect(sniffMime(bytes('<?xml version="1.0"?>\n<svg width="10"></svg>'))).toBe(
      'image/svg+xml'
    );
  });

  it('falls back to text shapes for json, xml and plain text', () => {
    expect(sniffMime(bytes('  {"a": 1}'))).toBe('application/json');
    expect(sniffMime(bytes('[1, 2, 3]'))).toBe('application/json');
    expect(sniffMime(bytes('<?xml version="1.0"?><root/>'))).toBe('application/xml');
    expect(sniffMime(bytes('hello world\nsecond line'))).toBe('text/plain');
  });

  it('refuses to call binary content text when a NUL byte is present', () => {
    expect(sniffMime(bytes('hello', 0x00, 'world'))).toBeNull();
  });

  it('returns null for an empty or unrecognised buffer', () => {
    expect(sniffMime(new Uint8Array(0))).toBeNull();
    expect(sniffMime(bytes(0xab, 0xcd, 0x00, 0xef))).toBeNull();
  });

  it('handles utf-8 text cut mid-character without throwing', () => {
    const full = new TextEncoder().encode('한글 텍스트 파일');
    expect(sniffMime(full.subarray(0, full.byteLength - 1))).toBe('text/plain');
  });
});
