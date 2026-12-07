import type {FileSource} from '@cvprun/viewers/core';

/** Blob 을 파일로 내려받는다. */
export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  // 내려받기가 시작된 뒤에 주소를 놓는다.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 소스 전체를 읽어 내려받는다(아카이브 안의 항목은 풀어서 받는다). */
export async function downloadSource(source: FileSource) {
  const bytes = await source.readAll();
  downloadBlob(
    source.name,
    new Blob([bytes], {type: source.declaredMime || 'application/octet-stream'})
  );
}
