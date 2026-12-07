/**
 * 파일 미리보기 보조 유틸리티.
 *
 * "무엇으로 열 수 있는가"의 판정은 `lib/viewers/registry.ts` 로 옮겼다. 여기에는
 * 렌더링용 mime 보정과 CSV 파서처럼 판정과 무관한 도구만 남는다. 구 API 이름
 * (`PreviewKind`·`getPreviewKinds`)은 호출부를 흔들지 않으려고 그대로 재수출한다.
 */

import {getExtension} from '@/lib/viewers/registry';
import {getPreviewKinds, type LegacyPreviewKind} from '@/lib/viewers/registry';

export type {LegacyPreviewKind as PreviewKind} from '@/lib/viewers/registry';
export {getPreviewKinds} from '@/lib/viewers/registry';

/** 파일 정보 다이얼로그가 보여 주는 대분류. 뷰어가 없으면 바이너리로 본다. */
export type FileCategory = LegacyPreviewKind | 'binary';

/** 파일의 대분류(이미지/영상/…/바이너리)를 반환한다. */
export function getFileCategory(name: string, mime: string): FileCategory {
  return getPreviewKinds(name, mime)[0] ?? 'binary';
}

const EXT_MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  aac: 'audio/aac',
  weba: 'audio/webm',
  // 3D · CAD. 미리보기는 없지만 타입이 없으면 direct(presign)와 proxy 경로가
  // 서로 다른 것을 말하게 된다 — 워커 표(`worker/lib/storage/mime.ts`)와 쌍이다.
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  dxf: 'image/vnd.dxf',
};

/**
 * 미리보기 렌더링용 mime 타입을 반환한다.
 * 저장된 타입이 비어있거나 octet-stream이면 확장자로 추론한다.
 */
export function getPreviewMime(name: string, mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime && mime !== 'application/octet-stream') {
    return mime;
  }
  return EXT_MIME_MAP[getExtension(name)] ?? 'application/octet-stream';
}

/**
 * 구분자를 첫 줄의 빈도로 고른다.
 *
 * 확장자가 `.csv` 여도 세미콜론으로 쓰인 파일이 흔하다(유럽 로케일의 엑셀).
 * 확장자만 믿으면 한 칸짜리 표가 표시된다.
 */
export function detectDelimiter(firstLine: string, ext: string): string {
  if (ext === 'tsv') {
    return '\t';
  }
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = 0;
  for (const candidate of candidates) {
    const count = firstLine.split(candidate).length - 1;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

/**
 * RFC 4180 스타일 CSV 파서. 따옴표 필드와 이스케이프("")를 처리한다.
 */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field === '') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}
