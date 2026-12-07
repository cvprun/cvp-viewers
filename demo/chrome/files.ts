/**
 * 끌어다 놓은 것에서 파일을 꺼낸다. 폴더를 놓으면 `webkitGetAsEntry` 로 안의 파일을 모두 읽고, 놓은 폴더부터의
 * 경로(`photos/2024/a.png`)를 함께 준다.
 */

/** 놓은 파일 하나와 놓은 자리부터의 경로. 파일 하나만 놓았으면 경로는 이름이다. */
export interface DroppedFile {
  path: string;
  file: File;
}

function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

function entryFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

/** `fullPath` 는 놓은 자리를 뿌리로 `/` 로 시작한다(`/photos/a.png`). */
function relativePath(entry: FileSystemEntry): string {
  return entry.fullPath.replace(/^\/+/, '') || entry.name;
}

async function filesIn(entry: FileSystemEntry): Promise<DroppedFile[]> {
  if (entry.isFile) {
    return [
      {path: relativePath(entry), file: await entryFile(entry as FileSystemFileEntry)},
    ];
  }
  if (!entry.isDirectory) return [];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const out: DroppedFile[] = [];
  // readEntries 는 한 번에 일부만 준다. 빈 배열이 올 때까지 부른다.
  for (
    let batch = await readEntries(reader);
    batch.length > 0;
    batch = await readEntries(reader)
  ) {
    for (const child of batch) out.push(...(await filesIn(child)));
  }
  return out;
}

/** 고른 파일(`<input type="file">`). 폴더를 고르면 `webkitRelativePath` 가 경로다. */
export function droppedFromFiles(files: readonly File[]): DroppedFile[] {
  return files.map(file => ({path: file.webkitRelativePath || file.name, file}));
}

/** `drop` 처리기 안에서 바로 부른다(항목은 처리기가 끝나면 비워진다). */
export function filesFromDataTransfer(data: DataTransfer): Promise<DroppedFile[]> {
  const files = [...data.files];
  const entries = [...data.items]
    .filter(item => item.kind === 'file')
    .map(item =>
      typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
    );
  if (!entries.some(entry => entry?.isDirectory)) {
    return Promise.resolve(droppedFromFiles(files));
  }
  return Promise.all(
    entries.map((entry, i) =>
      entry
        ? filesIn(entry)
        : Promise.resolve(files[i] ? droppedFromFiles([files[i]]) : [])
    )
  ).then(lists => lists.flat());
}

/** 끄는 것에 파일이 있는가. */
export function hasFiles(data: DataTransfer | null): boolean {
  return !!data && [...data.types].includes('Files');
}
