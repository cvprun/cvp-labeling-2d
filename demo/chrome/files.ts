/**
 * 끌어다 놓은 것에서 파일을 꺼낸다. 폴더를 놓으면 `webkitGetAsEntry` 로 안의 파일을 모두 읽는다.
 */

function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

function entryFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function filesIn(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) return [await entryFile(entry as FileSystemFileEntry)];
  if (!entry.isDirectory) return [];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const out: File[] = [];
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

/** `drop` 처리기 안에서 바로 부른다(항목은 처리기가 끝나면 비워진다). */
export function filesFromDataTransfer(data: DataTransfer): Promise<File[]> {
  const entries = [...data.items]
    .filter(item => item.kind === 'file')
    .map(item =>
      typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
    );
  if (!entries.some(entry => entry?.isDirectory)) {
    return Promise.resolve([...data.files]);
  }
  return Promise.all(
    entries.map((entry, i) =>
      entry ? filesIn(entry) : Promise.resolve([data.files[i]])
    )
  ).then(lists => lists.flat().filter(Boolean));
}

/** 끄는 것에 파일이 있는가. */
export function hasFiles(data: DataTransfer | null): boolean {
  return !!data && [...data.types].includes('Files');
}
